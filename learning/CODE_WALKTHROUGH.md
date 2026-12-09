# Code walkthrough

| Stage | Entry point | Inspect |
| --- | --- | --- |
| Browser routes | [main.tsx](../frontend/src/main.tsx) | Workspace, methodology, benchmark and navigation |
| Select and run | [Workspace.tsx](../frontend/src/pages/Workspace.tsx) | Source File, request state and manual edits |
| HTTP calls | [client.ts](../frontend/src/api/client.ts) | Multipart construction, fetch limits and structured errors |
| API admission | [main.py](../backend/app/main.py) | Stream limit, form cleanup and CPU slot |
| Safe image input | [quality.py](../backend/app/quality.py) | Format, EXIF, working grid, rim and quality flags |
| Disk and zone stages | [vision.py](../backend/app/vision.py) | Contours, Hough, contrast and radial gradient evidence |
| Unit conversion | [calibration.py](../backend/app/calibration.py) | Verified ratio and explicit null mm |
| Contract | [schemas.py](../backend/app/schemas.py) | Analysis, calibration, geometry and revision types |
| Viewer | [Viewer.tsx](../frontend/src/components/Viewer.tsx) | Raster and circles sharing an SVG transform |
| Review | [Results.tsx](../frontend/src/components/Results.tsx) | Original estimates, evidence and manual actions |
| CSV and JSON | [exports.ts](../frontend/src/utils/exports.ts) | Escaping, nulls and download |
| PDF | [reporting.py](../backend/app/reporting.py) | Validator, overlay, review notes and denominator |
| Audit and evaluation | [scripts](../scripts) | Source identity, actual intermediates and held-out matching |

Follow Amber grid. The client resolves the sample’s licensed relative URL against the configured API origin and downloads bytes as a File. FastAPI bounds and closes the multipart form before using an isolated CPU thread. The engine separates small disk proposals from larger candidate zones. It returns per-disk evidence in original pixels. React draws the raster and geometry together. Select a disk and modify a radius. The baseline record stays immutable, and a separate Revision holds the new geometry, action, timestamp and note.

For debugging, inspect the network response first. A missing photograph can come from the manifest URL, origin policy or source state. A shifted overlay points to dimensions, orientation or transforms. An aligned circle with an implausible radius calls for inspecting the edge evidence and corresponding source pixels.
