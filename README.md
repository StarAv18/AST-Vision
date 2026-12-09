# AST Vision

AST Vision is a research workspace that measures geometry in disk-diffusion photographs. It uses a CPU computer vision pipeline, a reviewable overlay and explicit abstention. The workflow is image selection → analysis → visual review → export. It provides no clinical classifications.

[Open AST Vision](https://ast-vision.vercel.app) · [Public API health](https://ast-vision-api.onrender.com/health)

## Run locally

Python 3.12 and Node 24 were used for the release. Node 22.12 or later in the 22 series also meets the package requirements.

```sh
git clone https://github.com/StarAv18/AST-Vision.git
cd AST-Vision
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.lock
npm ci --prefix frontend
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8009 --no-access-log
```

In another terminal, run `npm --prefix frontend run dev` and open `http://localhost:3000`. Vite proxies the API and samples locally. For a production build run `npm --prefix frontend run build` followed by `npm --prefix frontend run preview`, with FastAPI still running. See [deployment](docs/DEPLOYMENT.md) for hosting configuration.

## Verify

```sh
python -m pytest -q backend/tests
npm --prefix frontend test
npm --prefix frontend run build
npx --prefix frontend playwright install chromium
npm --prefix frontend run test:e2e
python scripts/audit_dataset.py
python scripts/inspect_gallery.py
```

Playwright starts FastAPI and Vite Preview when needed. Set `AST_E2E_URL` to run the same browser flows on a deployed instance. Set `AST_PYTHON` to the Python interpreter outside an activated virtual environment, and `AST_CHROMIUM_PATH` if using a compatible system Chromium.

## Use the workspace

Choose a public gallery photo or upload a still JPEG, PNG or WebP up to 10 MiB and 20 megapixels. Each dimension must be at least 64 pixels. Click **Run analysis**. The engine reports pixels by default. Select **Verified scale** only with a documented physical reference and matching image span. Open an overlay label or disk-table row to inspect evidence, edit circle geometry or reject an estimate. Export CSV, geometry and provenance in JSON, or a PDF with overlays. Files sent to the API are discarded after processing.

## Evidence and learning

- [Project milestones](PROJECT_STATE.md)
- [Verification and acceptance evidence](reports/VERIFICATION.md)
- [Boundary reliability update and dummy-data results](reports/RELIABILITY_UPDATE.md)
- [Learning notebook](learning/LEARNING_NOTEBOOK.md)
- [Code walkthrough](learning/CODE_WALKTHROUGH.md)
- [Interview preparation](learning/INTERVIEW_PREPARATION.md)
- [Dataset card](docs/DATASET_CARD.md) and [algorithm card](docs/MODEL_CARD.md)
- [Decisions](DECISIONS_LOG.md), [bugs and solutions](docs/BUGS_AND_SOLUTIONS.md) and [handoff](HANDOFF.md)

Four public development photographs are bundled. The held-out benchmark is explicitly unavailable because no independently audited matched zone labels or scale were obtained. The gallery figures show actual engine outputs for qualitative inspection.
