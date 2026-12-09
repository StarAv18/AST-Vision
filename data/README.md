# Gallery assets

Every asset is an unannotated photographic input. The bundled copies remove EXIF metadata and are JPEG re-encodings. The three AST Image Processing photographs also crop peripheral material, including printed sample tags. No zone geometry is drawn on these inputs.

- The amber grid, red grid and round plate come from AST Image Processing contributors. Repository license Apache-2.0. The exact revision, origin links, source hashes and crop boxes are in [samples.json](../configs/samples.json). [Upstream repository](https://github.com/mpascucci/AST-image-processing/tree/54111e874237f0c146760d514eea96131177878a)
- The reflective plate is a Wikimedia Commons photograph by Ajay Kumar Chaurasiya under CC0 1.0. [Source and license](https://commons.wikimedia.org/wiki/File:Lactococcus_garvieae_antibiogram_pattern_on_blood_agar.jpg)

`manifest.csv` records the SHA-256 for each exact distributed JPEG. Use `python scripts/prepare_samples.py` to regenerate and `python scripts/audit_dataset.py` to validate. Exact JPEG encoding is subject to Pillow/libjpeg version. The manifest records unknown isolate IDs, reference values, and calibrations as empty fields.

## Held-out evaluator input

The offline evaluator consumes an independently audited CSV with the columns below. Every row represents one reference disk center with a reference zone diameter in decoded image pixels. Group the source photographs before tuning and keep all derivatives with their source.

```text
group_id,plate_id,filename,image_sha256,split,reference_provenance,center_x_px,center_y_px,diameter_px
```

Use one versioned image per plate, unique centers, and the literal test split. Supply an independently selected center tolerance in original pixels. Keep private or redistribution-restricted input outside the repository.

```sh
python scripts/evaluate.py --references /path/to/audited.csv \
  --image-dir /path/to/authorized/images --center-tolerance-px YOUR_AUDITED_VALUE \
  --output /path/to/metrics.json
```

Without an eligible reference set, run `python scripts/evaluate.py` to reproduce the checked-in unavailable status.
