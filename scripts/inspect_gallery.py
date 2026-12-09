"""Reproduce actual intermediate outputs for the bundled development photographs."""
import csv
import json
import sys
from collections import Counter
from pathlib import Path

import cv2
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.app.quality import decode_image, plate_mask, preprocess
from backend.app.vision import analyze


def annotate(asset, data, result, output):
    image = decode_image(data)
    rgb, gray, _ = preprocess(image)
    mask, _ = plate_mask(gray)
    smoothed = cv2.GaussianBlur(gray, (5, 5), 0.9)
    enhanced = cv2.createCLAHE(clipLimit=2, tileGridSize=(8, 8)).apply(smoothed)
    grayscale = Image.fromarray(enhanced).convert("RGB")
    mask_image = Image.fromarray(cv2.bitwise_and(enhanced, enhanced, mask=mask)).convert("RGB")
    overlay = image.copy()
    draw = ImageDraw.Draw(overlay)
    for disk in result.disks:
        x, y = disk.center.x, disk.center.y
        r = disk.disk_radius_px
        draw.ellipse((x-r, y-r, x+r, y+r), outline="#bef1ff", width=4)
        if disk.zone_geometry is not None:
            r = disk.zone_geometry.radius_px
            color = "#65f6bf" if disk.status == "accepted" else "#ffc96d"
            draw.ellipse((x-r,y-r,x+r,y+r), outline=color, width=4)
    panel = Image.new("RGB", (1240, 355), "#142e2b")
    labels = ImageDraw.Draw(panel)
    for index, (im, label) in enumerate([
        (Image.fromarray(rgb), "Original"), (grayscale, "CLAHE grayscale"),
        (mask_image, "Rim mask applied"), (overlay, "Engine overlay"),
    ]):
        im.thumbnail((300, 310))
        panel.paste(im, (index * 310 + (310 - im.width) // 2, 32))
        labels.text((index * 310 + 9, 9), label, fill="#e7f5ef")
    panel.save(output / f"{asset}.webp", quality=87)


if __name__ == "__main__":
    directory = ROOT / "reports/figures"
    directory.mkdir(parents=True, exist_ok=True)
    summary = []
    with (ROOT / "data/manifest.csv").open(newline="") as handle:
        for row in csv.DictReader(handle):
            data = (ROOT / "data/samples" / row["filename"]).read_bytes()
            result = analyze(data)
            counts = Counter(disk.status for disk in result.disks)
            annotate(row["asset_id"], data, result, directory)
            summary.append({
                "asset_id": row["asset_id"], "disk_candidates": len(result.disks),
                "accepted": counts["accepted"], "review_required": counts["review_required"],
                "abstained": counts["abstained"], "image_flags": result.image_quality_flags,
                "width": result.image_width, "height": result.image_height,
                "calibration": result.calibration.status, "duration_ms": result.duration_ms,
            })
    print(json.dumps({"purpose": "Qualitative development-gallery runs", "images": summary}, indent=2))
