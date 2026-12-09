# AST Vision learning notebook

## Day 1 · Images, provenance and the API contract

A disk is a small printed circular object within a photograph. A zone is a larger candidate boundary around it. Imaging can estimate where both appear in the photograph. Biological interpretation is outside this product's scope. A scanner's reported diameter carries assumptions about its optics, calibration and boundary rules, so it cannot serve as independent expert truth without supporting evidence.

`Publisher → license and file manifest → approved originals → browser → pixel geometry`

Start by recording a source/version, asset identity, license and exact bytes. Then assign each plate or isolate a stable group before splitting. Keep unknown measurements blank. For example, two re-encoded files from one plate can have different SHA-256 hashes while representing the same physical group.

`backend/app/schemas.py` encodes nullable values and disallows non-finite floats. A missing value is represented by JSON null, so a CSV reader cannot confuse an abstention with a measured diameter of zero.

The source fallback uses three Apache-2.0 files from a pinned AST Image Processing revision and one CC0 Commons photograph. Each of the four published derivatives has a distinct plate ID and checksum. The audited resource manifest and stage-one gates are in the dataset card and project state.

Commands used include `pdfinfo`, `pdftotext -layout`, `gh repo view` and Dryad's dataset and version-file API requests. The PDF had 12 pages. The matching remote had no commits. Dryad returned CC0 and four named archives/files in version 4 metadata. Its browser download route returned 403 and the unauthenticated file API returned 401. Treat the publisher's counts as reported counts.

Tradeoff. Bundling a handful of audited originals makes a live demo reproducible even if the publisher is offline. It also hides much of the source distribution, so gallery runs cannot support a population-level accuracy claim.

Self-check

1. What is the predicted object? A disk center/radius and, when justified, a separate zone boundary.
2. What is observation provenance? The source and exact identity of the image and its associated metadata.
3. What does a null diameter mean? The engine did not supply a diameter.
4. Why split by plate? Measurements sharing a photo share lighting, optics and subject appearance.
5. Why compare source and decoded dimensions? EXIF rotations can exchange width and height.

## Day 2 · From image bytes to disk candidates

**Problem and theory.** A photograph mixes bright disks with printing, reflections and clutter. After decoding RGB and applying EXIF orientation, the engine uses a working grid whose longest edge is at most 1,050 pixels. Grayscale summarizes brightness with larger weight on green than blue. A Gaussian is a normalized distance-weighted average, so it smooths grain. Otsu thresholding chooses an intensity split that maximizes between-class variance. Contrast-limited adaptive histogram equalization (CLAHE) redistributes brightness locally, caps high histogram bins and blends the tiles.

```text
Decode → orient → reduced RGB → grayscale → possible plate mask
                               ├→ bright threshold → closed contours
                               └→ CLAHE + Hough → circular candidates
                                                        ↓
                                       contrast check → deduplicate
```

**Algorithm and code.** The functions in [quality.py](../backend/app/quality.py) validate content, normalize orientation, and derive an optional region from a large compact ellipse or rounded rectangle. An erosion shrinks a rectangular region away from its bright rim. In [vision.py](../backend/app/vision.py), disk_candidates unions two proposal mechanisms. Bright threshold contours need circularity Q = 4πA/P² and high fill within an enclosing circle. Hough circle detection accumulates center votes. An edge at (x, y) with normal u and a proposed radius r supports a center near (x, y) ± r·u. The engine measures the median inner-minus-outer intensity and the fraction of the annulus with a positive step, ranks surviving candidates, then suppresses nearby duplicates.

**Worked example.** An ideal disk of radius 14 px has area about 616 px² and perimeter about 88 px, so Q ≈ 1. A square's Q is π/4. Real contours use discrete pixels. A rim reflection can still look bright, but an outer sampling ring that leaves the inset region fails validation.

**Observed command, failure and tests.** Run `python scripts/inspect_gallery.py` for the [image panels](../reports/figures). On Amber grid, the initial overlay had 20 candidates and the inspection found four on the rim. The inset mask reduced this to 16 candidates in the final gallery run. The real-image regression checks a visually reviewed center window and a broad candidate-count tolerance. The reflective photo still shows ambiguous marks. Hough can handle broken contours at additional CPU cost. A learned detector would need diverse, independently labeled data.

Self-check

1. What is lost by shrinking? Fine edges and some center precision.
2. What does CLAHE change? Local contrast, leaving coordinates unchanged.
3. Why combine proposals? Different mechanisms recover different partially visible disks.
4. Why erode the rim mask? To remove a bright structure that caused repeated false candidates.
5. Why suppress nearby circles? Several proposals may describe one disk.

## Day 3 · Zone evidence, calibration and abstention

**Problem and theory.** A zone is a larger transition around a disk. Its edge may be faint, interrupted or noncircular. For center (x,y), angle θ and radius r, sample gθ(r) = I(x + r cos θ, y + r sin θ). Interpolation handles noninteger coordinates. Smooth each ray, then estimate the derivative by differences along r. Aggregate outward brightening and darkening separately. Peak prominence measures how much a peak rises above the nearby background. Angular support is the fraction of rays with a consistent signed gradient near the peak.

```text
Disk center → 96 radial profiles → smooth and differentiate → peak evidence
                 └→ mask frame, rim and neighbor pixels             ↓
                                      supported / review / abstain
```

**Algorithm and code.** Estimate_zone in [vision.py](../backend/app/vision.py) starts beyond the disk edge, samples grayscale, removes unusable positions and scores each peak. Weak evidence yields no geometry. A clipped winning boundary yields no geometry and an edge flag. Neighboring disks, overlapping zone circles, marginal support and competing peaks add review signals. [calibration.py](../backend/app/calibration.py) converts verified physical length L and corresponding image span d to s = L/d. Diameter in mm is 2rs with r in decoded pixels. A recognized tilted plate withholds mm. Neither the engine nor the UI assumes a nominal physical disk size.

**Worked example.** If 63 of 96 rays agree, the heuristic support is about 0.656. A 62 px work radius at scale 0.5 corresponds to original radius 124 px and diameter 248 px. A verified 25 mm span mapped to 500 px produces 0.05 mm/px and 12.4 mm. Without verified scale, the same measurement reports 248 px with a null mm field.

**Observed command, failure and tests.** The synthetic test recovered a separate disk of roughly 14 px radius and zone near 62 px radius. A weak edge yielded a disk with no zone. `python -m pytest -q backend/tests` also covers clipping, neighbor overlap, invalid calibration and missing scale. The real gallery contains frequent provisional values and abstentions. A circle keeps the interface and diameter meaning simple while failing to describe lopsided or irregular boundaries. A polygon would need a different definition of diameter.

Self-check

1. Why skip the innermost radii? They can contain the stronger paper edge.
2. Why account for both signs? Different lighting can invert a real intensity transition.
3. Is support a correctness probability? It measures gradient agreement across rays.
4. When is diameter null? When the engine abstains or the reviewer rejects the current measurement.
5. What does one scale assume? Roughly uniform projection for the image area being measured.

## Day 4 · FastAPI, React and coordinate alignment

**Problem.** A changing source, viewport or request result must not cause circles to attach to the wrong image. The original geometry must remain available after a manual edit.

```text
Gallery image or upload → same File and multipart → FastAPI → CPU engine
        │                                                       │
        └→ raster in SVG ← original coordinate system ← analysis JSON
                                      ↓
                              disk ID + revision → exports
```

**Algorithm and code.** [Workspace.tsx](../frontend/src/pages/Workspace.tsx) loads the public manifest, converts the selected sample Blob to a File, and calls the same analyzer client for both sources. Abort signals stop stale UI work. The button and in-flight ref guard repeated submissions. [Viewer.tsx](../frontend/src/components/Viewer.tsx) draws the raster and circles into the same SVG viewBox. Zoom and pan affect the complete element. [Results.tsx](../frontend/src/components/Results.tsx) stores separate manual revisions and derives displayed values from the active revision and scale.

[main.py](../backend/app/main.py) counts multipart bytes as they arrive, closes parsed form objects, and submits only bounded validated data. A worker slot stays occupied until the future finishes even if the client cancels or times out. A timeout does not interrupt native OpenCV code. Invalid parameters return 400, excessive size 413, unsupported format 415, damaged image data 422, a busy worker 429 and timeout 504.

**Worked example.** For a 1,440 px wide image displayed at 720 CSS px, a 40 px radius appears as 20 screen pixels when width controls fit. At 125% zoom it appears as 25 screen pixels. The exported radius is 40 px in both cases. Saving the 40 px zone radius yields an 80 px revision and leaves the original unmodified.

**Observed command, failure and tests.** The first multipart integration run failed because direct parsing returns FormData without an async context manager. Closing it explicitly in finally fixed the failure. Playwright checks image and overlay transforms before and after zoom and resize, retries an aborted request, confirms a calibrated upload and checks baseline plus revision in exported JSON. SVG offers accessibility and straightforward interaction at this workload. Canvas would trade those features for denser drawing.

Self-check

1. Why share an upload path? Sample and custom inputs receive identical validation and inference.
2. Why compare client and engine durations separately? Network and cold-start waits fall outside the engine timer.
3. Why block a second worker job? Each decode and native analysis uses memory and CPU.
4. Why use original coordinates? Resize and zoom can be derived without changing the measurement.
5. Why capture manual provenance? A human correction is evidence with a different source.

## Day 5 · Evaluation, matching, and leakage

**Problem and theory.** A live output demonstrates inference. Comparing it against independent measurements requires stable labels, group identity and the same unit. Detection locates objects. Segmentation identifies their spatial support. If annotated centers are available, precision = TP/(TP+FP) and recall = TP/(TP+FN) under a declared match rule. With masks A and B, IoU = |A∩B|/|A∪B| and Dice = 2|A∩B|/(|A|+|B|). A circle parameterizes a boundary without labeling every pixel.

```text
Image provenance → lock disjoint groups → independently audited held-out labels
                                                          ↓
                                   one-to-one center matches and units
                                                          ↓
                                      errors + coverage + abstentions
```

**Algorithm and code.** [evaluate.py](../scripts/evaluate.py) rejects known development group IDs and exact duplicate images. An explicit center tolerance constrains a one-to-one minimum-cost assignment. Invalid pairs get a penalty larger than the total possible valid distance cost. For each eligible reference, matched non-null geometry contributes to error or the reference is counted as missed/abstained. For e = predicted − reference, MAE = mean(|e|), RMSE = √mean(e²), bias = mean(e) and coverage = usable pairs / eligible references. The frontend can plot predicted versus reference with y = x and difference versus mean at ((p+r)/2, p−r).

**Worked example.** Hypothetical reference/prediction pairs (100, 102) and (80, 76) have errors +2 and −4. MAE is 3 px, RMSE is √10 ≈ 3.16 px, and bias is −1 px. If a third reference is missed, coverage is 2/3. This calculation is illustrative.

**Observed command, failure and tests.** `python scripts/audit_dataset.py --dryad` verified four bundled photo checksums and Dryad version metadata. Dryad archives returned 401 or 403. The four bundled development assets have no independently audited matched diameters. `python scripts/evaluate.py` recorded zero reference plates and zero measurements. Browser tests verify the unavailable state. A scanner-derived measurement would be a distinct comparison target that may share systematic bias. The same plate's crop, raw view and measured view must stay in one group.

Self-check

1. Why match centers before measuring error? A diameter must correspond to the same physical disk.
2. Why report RMSE alongside MAE? Squaring puts greater weight on outliers.
3. Why include coverage? Abstaining on difficult images changes the observed error distribution.
4. Why group by plate or isolate? Related images share specimen and acquisition features.
5. Which quantitative performance can you claim? None from the currently eligible reference set.

## Day 6 · Formats, containers and public verification

**Problem.** The product needs portable reports, reproducible hosting and account-free access to the workspace.

```text
GitHub source → CI + versioned builds
                   ├→ Vercel static app → HTTPS origin allowance → Render API
                   └→ public browser test → results, requests and downloads
```

**Algorithms and code.** [exports.ts](../frontend/src/utils/exports.ts) escapes CSV quotes and formula-like text. JSON retains original geometry, reviews and source data. [reporting.py](../backend/app/reporting.py) validates the submitted image dimensions, status, calibration and edit geometry. It renders decoded raster and circles to PDF. PDF coordinates grow up from the bottom-left. At scale s and view height H, image y maps to Y = H − sy. Dashed outlines mark earlier geometry with a revision. The summary counts current values without rejected and abstained estimates.

**Worked example.** At 0.2 pt/px in a 280 pt-high view, image y = 100 maps to 260 points. A 40 px radius maps to 8 points. If two of four disks have current measurements, including a provisional value, the denominator is two of four.

**Observed command, failure and tests.** `npm --prefix frontend run build` first built a 645.31 kB initial JS bundle. Lazily loading charts reduced the initial chunk to about 224 kB. Git linking on Vercel failed with a missing GitHub Login Connection, so the release used Vercel's source-file deployment. The Dockerfile pins Python dependencies and runs as a non-root user. The frontend compiles the API origin into public JS. CORS matches the public frontend origin. Browser tests confirm download payloads and direct route reloads. See [deployment](../docs/DEPLOYMENT.md).

**Tradeoffs.** Separate static hosting keeps the frontend responsive during backend startup, with two release records and cross-origin configuration. A same-origin container would simplify origin handling but couple the frontend to backend wake-up. Free-tier capacity can limit concurrency and startup behavior.

Self-check

1. Why invert image y for PDF? The two systems have opposite vertical direction.
2. Why validate report geometry again? Clients can send inconsistent dimensions, values and positions.
3. Is the Vite API URL a secret? A browser bundle exposes it publicly.
4. Why lazy-load charts? The unavailable benchmark and standard viewer need no chart runtime.
5. What is deployment verification? Provider readiness and actual unauthenticated production requests.

## Day 7 · Reproduction and interview defense

**Problem.** A reviewer needs to reproduce the released behavior, understand observed failures and distinguish software support from measured accuracy.

```text
Clean checkout → lockfile installs → unit + integration → production build
                                                           ↓
Browser sample + upload → review + export → evidence and limitations
```

**Algorithm and code.** Start at [PROJECT_STATE.md](../PROJECT_STATE.md), install lockfiles, run the three suites and reproduce the qualitative gallery output. Inspect [verification evidence](../reports/VERIFICATION.md) and provider release metadata. [Bugs and solutions](../docs/BUGS_AND_SOLUTIONS.md) captures the original multipart 500, oversized initial bundle, rim reflections and Git import blocker.

**Worked example.** A large suspect circle may follow a reflection. Open the estimate, inspect Original and Overlay at the same zoom, and check for competing peaks. If the visible arc supports a smaller radius, enter it with an explicit review note while preserving the baseline. If the photo cannot support a boundary, reject it. Open the JSON to explain both values.

**Observed command, failure and tests.** See the recorded clean checkout commands, public Playwright run and verified health response in the evidence folder. The largest remaining evidence gap is an eligible held-out reference set. Adding labels and a fixed prospective matching protocol would make coverage and error claims possible. A learned method would require a comparison on identical held-out groups.

Self-check

1. What can you defend today? End-to-end image geometry and reviewable exports from actual inference.
2. What cannot the sample count show? Accuracy on a larger reference population.
3. What was the most visible correction? Four rim marks on the amber example disappeared after masking.
4. What is the project’s response to ambiguity? Flag or abstain, then allow documented manual review.
5. What would you evaluate next? Independent plate-matched reference geometry and coverage across varied acquisition conditions.
