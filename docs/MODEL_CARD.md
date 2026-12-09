# Algorithm card

**Engine** `classical-1.1.0`. Deterministic classical computer vision on CPU. A request ID and elapsed time vary by run. No trained weights or biological labels enter the engine.

**Input** still JPEG, PNG or WebP, EXIF-oriented and converted to RGB. The working image's long edge is at most 1,050 pixels. Circles and radii return in the full decoded image's coordinate system. Resampling and integer rounding introduce subpixel working-grid error.

**Output** disk center, disk radius, candidate zone geometry, diameter, heuristic quality flags, angular edge evidence and optional calibrated value. `accepted` means the engine's heuristics found sufficient support. `review_required` means a provisional circle has quality or ambiguity flags. `abstained` means no diameter was supplied. A manual revision is a user observation.

**Mechanisms** bright connected contours and Hough candidates, contrast and angular consistency rejection, nonmaximum suppression, a possible elliptical or rounded rectangular plate region, 96-ray polar sampling, 1-D Gaussian smoothing, signed radial gradients, prominence, sustained intensity changes, quarter-circle support, clipping and overlap checks.

**Evidence** the [gallery observations](../reports/gallery-observations.json) and [actual intermediate figures](../reports/figures) cover four development photos. The benchmark has zero eligible reference measurements. Detection recall, precision, IoU, Dice, diameter MAE, RMSE and bias are unavailable.

**Failure modes** reflective rims can resemble disks. Weak or noncircular boundaries, lopsided halos, touching zones, shadows and a cluttered background can cause false or missed candidates. A saturated area flag can confuse bright disk material with glare, and the absence of a flag does not certify quality. Perspective checks require recognizable geometry with no known true shape for arbitrary images. A caller can enter an inaccurate scale. The engine uses one global scale, since one reference cannot prove spatial consistency under perspective.

**Transport and review** no application database or persisted uploaded imagery. Analysis and report generation hold bounded temporary data during a request. Exports carry original and revised geometry separately. Review tools operate on detected disks. They cannot add a missed disk. No batch processing, OCR, susceptibility classification or learned segmentation is included.
