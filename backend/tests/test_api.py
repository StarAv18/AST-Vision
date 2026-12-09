import json
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.config import MAX_UPLOAD
from backend.app.main import app, slots
from test_pipeline import geometry_image

client = TestClient(app)


def post(data, fields=None, name="plate.png"):
    return client.post("/api/v1/analyze", files={"image": (name, data)}, data=fields or {})


def test_health_manifest_sample_and_benchmark():
    assert client.get("/health").json()["status"] == "ok"
    samples = client.get("/api/v1/samples").json()["samples"]
    assert len(samples) == 4
    assert len({s["asset_id"] for s in samples}) == 4
    for sample in samples:
        image = client.get(sample["image_url"])
        assert image.status_code == 200
        result = post(image.content, name="sample.jpg")
        assert result.status_code == 200
        assert result.json()["disks"]
        assert not sample["has_calibration"]
    benchmark = client.get("/api/v1/benchmark").json()
    assert benchmark["status"] == "unavailable"
    assert benchmark["reference_measurement_count"] == 0


@pytest.mark.parametrize(("data", "status", "error"), [
    (b"this is not an image", 415, "unsupported_format"),
    (b"\x89PNG\r\n\x1a\n", 422, "invalid_image"),
    (b"0" * (MAX_UPLOAD + 1), 413, "upload_limit"),
], ids=["unsupported", "corrupted", "oversized"])
def test_structured_image_errors(data, status, error):
    response = post(data, name="looks-legitimate.png")
    assert response.status_code == status
    assert response.json()["error"]["code"] == error


def test_pixel_limit_and_missing_image():
    image = BytesIO()
    Image.new("L", (4500, 4500)).save(image, "PNG")
    assert post(image.getvalue()).json()["error"]["code"] == "pixel_limit"
    assert client.post("/api/v1/analyze", data={}).status_code == 400


def test_invalid_calibration_and_explicit_missing_scale():
    assert post(geometry_image(), {"calibration": '{"reference_mm":0}'}).status_code == 400
    result = post(geometry_image()).json()
    assert result["calibration"]["status"] == "pixel_only"
    assert "missing_scale" in result["image_quality_flags"]
    reference = {"reference_mm": 10, "reference_px": 100, "source": "Ruler", "verified": True}
    response = post(geometry_image(), {"calibration": json.dumps(reference)})
    assert response.status_code == 200
    disk = response.json()["disks"][0]
    assert disk["diameter_mm"] == pytest.approx(disk["diameter_px"] * 0.1, abs=1e-4)


def test_empty_candidates_and_capacity_limit():
    result = post(geometry_image(zones=(), disks=())).json()
    assert result["disks"] == []
    assert result["warnings"]
    assert slots.acquire(blocking=False)
    try:
        assert post(geometry_image()).status_code == 429
    finally:
        slots.release()


def test_pdf_contains_report_and_rejects_out_of_image_revision():
    image = geometry_image()
    analysis = post(image).json()
    disk_id = analysis["disks"][0]["id"]
    revision = {"disk_id": disk_id, "action": "corrected", "source": "manual", "note": "Visible arc",
                "timestamp": "2026-12-09T09:00:00Z", "zone_geometry":
                {"kind": "circle", "center": {"x": 208, "y": 210}, "radius_px": 60}}
    report = {"analysis": analysis, "source_id": "synthetic-test", "revisions": [revision]}
    send = lambda: client.post("/api/v1/report", files={"image": ("plate.png", image)},
                               data={"report": json.dumps(report)})
    response = send()
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.content.startswith(b"%PDF-") and len(response.content) > 2500
    revision["zone_geometry"]["radius_px"] = 6000
    assert send().status_code == 400
