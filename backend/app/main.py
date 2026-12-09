"""FastAPI HTTP boundary with admission control for uploads and CPU work."""
import asyncio
import csv
import logging
from concurrent.futures import ThreadPoolExecutor
from threading import BoundedSemaphore

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError
from starlette.datastructures import UploadFile

from .config import ALLOWED_ORIGINS, ANALYSIS_TIMEOUT, BUILD_VERSION, ENGINE_VERSION, MAX_BODY, MAX_UPLOAD, ROOT
from .quality import ImageError
from .reporting import make_pdf
from .schemas import Analysis, CalibrationInput, Report
from .vision import analyze

logger = logging.getLogger(__name__)
app = FastAPI(title="AST Vision", version="1.0.0")
slots = BoundedSemaphore(1)
workers = ThreadPoolExecutor(max_workers=1, thread_name_prefix="geometry")
app.add_middleware(CORSMiddleware, allow_origins=ALLOWED_ORIGINS, allow_methods=["GET", "POST"],
                   allow_headers=["Content-Type"])
app.mount("/samples", StaticFiles(directory=ROOT / "data" / "samples"), name="sample-files")


def error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message}})


class BodyTooLarge(Exception):
    pass


@app.exception_handler(RequestValidationError)
async def request_error(_request, _exception):
    return error(400, "invalid_parameters", "Check the request parameters.")


@app.exception_handler(Exception)
async def internal_error(request, exception):
    logger.error("Unhandled %s in %s", type(exception).__name__, request.url.path)
    return error(500, "internal_error", "Processing failed. Try the request again.")


async def bounded_form(request: Request):
    length = request.headers.get("content-length")
    if length:
        try:
            if int(length) > MAX_BODY:
                raise BodyTooLarge
        except ValueError as exc:
            raise ImageError(400, "invalid_length", "Invalid request length.") from exc
    total = 0
    # Reject over-limit chunked requests before the multipart parser can spool more.
    async def chunks():
        nonlocal total
        from starlette.formparsers import MultiPartException
        async for chunk in request.stream():
            total += len(chunk)
            if total > MAX_BODY:
                raise MultiPartException("body_limit")
            yield chunk

    from starlette.formparsers import MultiPartException, MultiPartParser
    if not request.headers.get("content-type", "").lower().startswith("multipart/form-data"):
        raise ImageError(400, "expected_multipart", "Send a multipart image request.")
    try:
        return await MultiPartParser(request.headers, chunks(), max_files=1, max_fields=3,
                                     max_part_size=720 * 1024).parse()
    except MultiPartException as exc:
        if exc.message == "body_limit":
            raise BodyTooLarge from exc
        raise ImageError(400, "invalid_form", "The multipart request is invalid.") from exc


async def run_work(request, operation):
    if not slots.acquire(blocking=False):
        return error(429, "busy", "The analysis worker is busy. Please retry in a moment.")
    future = None
    try:
        form = await asyncio.wait_for(bounded_form(request), timeout=25)
        async with form:
            image = form.get("image")
            if not isinstance(image, UploadFile):
                return error(400, "missing_image", "Include an image file.")
            data = await image.read(MAX_UPLOAD + 1)
            if len(data) > MAX_UPLOAD:
                return error(413, "upload_limit", "The image exceeds 10 MB.")
            parameters = operation[0](form)
        future = workers.submit(operation[1], data, parameters)
        future.add_done_callback(lambda _: slots.release())
        return await asyncio.wait_for(asyncio.shield(asyncio.wrap_future(future)), timeout=ANALYSIS_TIMEOUT)
    except BodyTooLarge:
        return error(413, "upload_limit", "The request exceeds the upload limit.")
    except ImageError as exc:
        return error(exc.status, exc.code, str(exc))
    except ValidationError:
        return error(400, "invalid_parameters", "The measurements or calibration fields are invalid.")
    except ValueError as exc:
        return error(400, "invalid_parameters", str(exc))
    except TimeoutError:
        return error(504, "timeout", "Processing took too long. Try a smaller image.")
    finally:
        if future is None:
            slots.release()


def read_calibration(form):
    value = form.get("calibration")
    return CalibrationInput.model_validate_json(value) if value else None


@app.get("/health")
def health():
    return {"status": "ok", "build_version": BUILD_VERSION, "engine_version": ENGINE_VERSION}


@app.get("/api/v1/samples")
def samples(request: Request):
    with (ROOT / "data" / "manifest.csv").open(encoding="utf-8", newline="") as stream:
        items = [
            {**{key: row[key] for key in ("asset_id", "title", "source_url", "license", "attribution")},
             "image_url": str(request.url_for("sample-files", path=row["filename"])),
             "has_calibration": bool(row["calibration_source"])}
            for row in csv.DictReader(stream) if row["eligibility"] == "gallery"
        ]
    return {"samples": items}


@app.get("/api/v1/benchmark")
def benchmark():
    import json
    return json.loads((ROOT / "reports" / "metrics.json").read_text(encoding="utf-8"))


@app.post("/api/v1/analyze", response_model=Analysis, responses={400: {}, 413: {}, 415: {}, 422: {}, 429: {}, 504: {}})
async def analyze_image(request: Request):
    return await run_work(request, (read_calibration, analyze))


def read_report(form):
    value = form.get("report")
    if not isinstance(value, str):
        raise ValueError("Include the analysis and revisions.")
    return Report.model_validate_json(value)


def create_report(data, report):
    return Response(make_pdf(data, report), media_type="application/pdf", headers={
        "Content-Disposition": 'attachment; filename="ast-vision-report.pdf"',
        "Cache-Control": "no-store",
    })


@app.post("/api/v1/report", responses={200: {"content": {"application/pdf": {}}}})
async def report_image(request: Request):
    return await run_work(request, (read_report, create_report))
