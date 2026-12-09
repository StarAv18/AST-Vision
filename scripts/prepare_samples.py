"""Fetch the licensed, versioned gallery assets and record hashes and attribution."""
import csv
import hashlib
import io
import json
from pathlib import Path
from urllib.request import Request, urlopen

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / "configs" / "samples.json"
FIELDS = ("asset_id", "filename", "source_url", "license", "checksum", "isolate_id", "plate_id",
          "reference_type", "reference_value", "unit", "calibration_source", "split", "eligibility",
          "exclusion_reason", "title", "attribution")


def main():
    assets = json.loads(CONFIG.read_text())
    directory = ROOT / "data" / "samples"
    directory.mkdir(parents=True, exist_ok=True)
    rows = []
    for asset in assets:
        resource = Request(asset["download_url"], headers={"User-Agent": "AST-Vision asset audit/1.0"})
        with urlopen(resource, timeout=90) as response:
            content = response.read()
        if hashlib.sha256(content).hexdigest() != asset["upstream_sha256"]:
            raise ValueError(f"Source bytes changed for {asset['asset_id']}. Re-audit the asset.")
        filename = asset["asset_id"] + ".jpg"
        out = directory / filename
        with Image.open(io.BytesIO(content)) as source:
            image = ImageOps.exif_transpose(source).convert("RGB")
            if "crop_box" in asset:
                image = image.crop(asset["crop_box"])
            image.thumbnail((1440, 1440), Image.Resampling.LANCZOS)
            image.save(out, quality=92, optimize=True)
        row = {key: asset[key] for key in ("asset_id", "source_url", "license", "title", "attribution")}
        row.update(filename=filename, checksum=hashlib.sha256(out.read_bytes()).hexdigest(),
                   plate_id=asset["plate_id"], split="development", eligibility="gallery",
                   exclusion_reason="No independently matched reference geometry or verified scale")
        rows.append(row)
    with (ROOT / "data" / "manifest.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(rows)


if __name__ == "__main__":
    main()
