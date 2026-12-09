# Verification and acceptance evidence

Frontend release source `bd4ff5a36a35a4bd016606a6d81c48cf97b340b0`. API release source `022da9703da2a665bc5b8f3bbd5a112381f8b6c5` adds portable non-root runtime ownership. Source release checks and production browser tests ran on 9 December 2026. See the recorded [deployment IDs and times](../docs/DEPLOYMENT.md).

| Gate | Result and evidence |
| --- | --- |
| Handbook and repository | All 12 supplied pages read. Separate original methodology PDF absent. Existing GitHub repo initialized with working increments. |
| License and data audit | Four redistributable development photographs. Exact hashes, formats and source identifiers audited in [dataset-audit.json](dataset-audit.json). Dryad metadata and README inspected. Archives unavailable. |
| Live detected geometry | All four bundled photos analyzed by the same upload endpoint. [Actual image stages and overlays](figures) and [gallery observations](gallery-observations.json). |
| Calibration, abstention, quality and review | Pytest and public browser coverage for measured pixels, verified scale conversion, no scale, no disks, clipping, overlap, edit and reject. |
| Export | Public browser tested and inspected CSV, JSON and PDF downloads. [Live response](evidence/live-amber-analysis.json) and [PDF produced by the deployed API](evidence/sample-research-report.pdf). |
| Production frontend | HTTP 200 and functional Playwright checks for the public Vercel app, including mobile layout and direct routes. [Transcript](evidence/playwright-public.txt). |
| Production API | Public /health returned the released SHA. CORS preflight permits the canonical frontend origin. Live samples, upload and PDF checked via browser. [Health result](evidence/production-health.json). |
| Reproducibility | Separate clone at the release SHA installed both dependency locks, passed 18 backend tests and 5 frontend unit tests, and built Vite production assets. [Frontend source CI](https://github.com/StarAv18/AST-Vision/actions/runs/48239429372) and [final API source CI](https://github.com/StarAv18/AST-Vision/actions/runs/48240685765) passed. |
| Offline evaluator | Three additional tests cover metric arithmetic, one-to-one matching and development-group rejection. Final local suite passed 21. |
| Held-out reference benchmark | Unavailable. 0 eligible held-out plates and 0 matched reference measurements. [Artifact](metrics.json). |
| API container | Production Render started the corrected image. The corrected local Docker build completed after mounting the Cloud CA. Local container creation was blocked by executor Docker storage. |
| Learning handoff | Notebook, walkthrough, decisions, bug records, dataset and algorithm cards, interview guide and [handoff](../HANDOFF.md). |

The [production build checksum comparison](evidence/frontend-build-checksums.json) independently matched all five deployed frontend assets byte-for-byte against a local build with the same release inputs and configuration.

## Executed commands

| Command | Observed result |
| --- | --- |
| `python -m pytest -q backend/tests` | 21 local tests passed in 5.73 s with the evaluator tests. |
| `npm --prefix frontend test` | 5 frontend unit tests passed. |
| `npm --prefix frontend run build` | Passed with Vite 7.3.8. Initial bundle 223.55 kB and charts in a separate 422.06 kB chunk before gzip in the local build. |
| `npm --prefix frontend run test:e2e` | 4 local browser tests passed against the production bundle. |
| `AST_E2E_URL=https://ast-vision.vercel.app npm --prefix frontend run test:e2e` | 4 public browser tests passed in 34.7 s using system Chromium, with no login or authorization bypass. |
| `npm --prefix frontend audit` | npm reported 0 vulnerabilities on the locked install at verification time. |
| `python scripts/audit_dataset.py --dryad` | Four exact JPEG gallery checksums verified and Dryad metadata recorded. |
| `python scripts/evaluate.py` | Recorded unavailable status with zero eligible references. |

Local screenshots are [desktop](evidence/local-workspace-desktop.webp) and [mobile](evidence/local-workspace-mobile.webp). The live public tests exercise loading and retry, pixel and verified calibration, no-disk and damaged uploads, shared overlay transforms, correction/rejection, all export formats, responsive width and direct routes.

The Amber grid post-mask observation was 16 disk candidates, 5 accepted zone estimates, 1 flagged provisional estimate and 10 abstentions. Review of one development photograph does not establish performance on other images. The published PDF is a verification example with an explicitly manual adjustment.
