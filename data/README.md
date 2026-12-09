# Gallery assets

Every asset is an unannotated photographic input. The bundled copies remove EXIF metadata and are JPEG re-encodings. The three AST Image Processing photographs also crop peripheral material, including printed sample tags. No zone geometry is drawn on these inputs.

- The amber grid, red grid and round plate come from AST Image Processing contributors. Repository license Apache-2.0. The exact revision, origin links, source hashes and crop boxes are in [samples.json](../configs/samples.json). [Upstream repository](https://github.com/mpascucci/AST-image-processing/tree/54111e874237f0c146760d514eea96131177878a)
- The reflective plate is a Wikimedia Commons photograph by Ajay Kumar Chaurasiya under CC0 1.0. [Source and license](https://commons.wikimedia.org/wiki/File:Lactococcus_garvieae_antibiogram_pattern_on_blood_agar.jpg)

`manifest.csv` records the SHA-256 for each exact distributed JPEG. Use `python scripts/prepare_samples.py` to regenerate and `python scripts/audit_dataset.py` to validate. Exact JPEG encoding is subject to Pillow/libjpeg version. The manifest records unknown isolate IDs, reference values, and calibrations as empty fields.
