# AST Vision learning notebook

## Day 1 · Images, provenance and the API contract

A disk is a small printed circular object within a photograph. A zone is a larger candidate boundary around it. Imaging can estimate where both appear in the photograph. Biological interpretation is outside this product's scope. A scanner's reported diameter carries assumptions about its optics, calibration and boundary rules, so it cannot serve as independent expert truth without supporting evidence.

`Publisher → license and file manifest → approved originals → browser → pixel geometry`

Start by recording a source/version, asset identity, license and exact bytes. Then assign each plate or isolate a stable group before splitting. Keep unknown measurements blank. For example, two re-encoded files from one plate can have different SHA-256 hashes while representing the same physical group.

`backend/app/schemas.py` encodes nullable values and disallows non-finite floats. A missing value is represented by JSON null, so a CSV reader cannot confuse an abstention with a measured diameter of zero.

Commands used include `pdfinfo`, `pdftotext -layout`, `gh repo view` and Dryad's dataset and version-file API requests. The PDF had 12 pages. The matching remote had no commits. Dryad returned CC0 and four named archives/files in version 4 metadata. Its browser download route returned 403 and the unauthenticated file API returned 401. Treat the publisher's counts as reported counts.

Tradeoff. Bundling a handful of audited originals makes a live demo reproducible even if the publisher is offline. It also hides much of the source distribution, so gallery runs cannot support a population-level accuracy claim.

Self-check

1. What is the predicted object? A disk center/radius and, when justified, a separate zone boundary.
2. What is observation provenance? The source and exact identity of the image and its associated metadata.
3. What does a null diameter mean? The engine did not supply a diameter.
4. Why split by plate? Measurements sharing a photo share lighting, optics and subject appearance.
5. Why compare source and decoded dimensions? EXIF rotations can exchange width and height.
