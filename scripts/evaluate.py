"""Offline held-out evaluation against independently audited circle diameters in pixels."""
import argparse
import csv
import hashlib
import json
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
from scipy.optimize import linear_sum_assignment

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.app.config import ENGINE_VERSION
from backend.app.vision import analyze

UNAVAILABLE = {
    "status": "unavailable", "run_id": None, "reference_plate_count": 0,
    "reference_measurement_count": 0,
    "reason": "No independently validated, matched zone diameters or verified scales are available for the bundled images.",
}


def match_centers(reference, disks, tolerance):
    if not reference or not disks:
        return {}
    expected = np.array([[float(row["center_x_px"]), float(row["center_y_px"])] for row in reference])
    estimated = np.array([[disk.center.x, disk.center.y] for disk in disks])
    distance = np.linalg.norm(expected[:, None] - estimated[None, :], axis=2)
    # A large penalty makes valid match count dominate aggregate center distance.
    penalty = tolerance * (max(distance.shape) + 1)
    cost = np.where(distance <= tolerance, distance, penalty)
    i, j = linear_sum_assignment(cost)
    return {int(a): disks[int(b)] for a, b in zip(i, j) if distance[a, b] <= tolerance}


def summarize(pairs):
    errors = np.array([p["predicted"] - p["reference"] for p in pairs], dtype=float)
    if not len(errors):
        return {"mae": None, "rmse": None, "bias": None}
    return {"mae": float(np.mean(np.abs(errors))), "rmse": float(np.sqrt(np.mean(errors ** 2))),
            "bias": float(np.mean(errors))}


def evaluate(path, image_root, tolerance):
    grouped = defaultdict(list)
    digest = hashlib.sha256(path.read_bytes())
    upstream_groups = set()
    plate_groups = {}
    seen_centers = set()
    with (ROOT / "data/manifest.csv").open(newline="", encoding="utf-8") as stream:
        gallery = list(csv.DictReader(stream))
    development_groups = {row[key] for row in gallery for key in ("plate_id", "isolate_id") if row[key]}
    development_hashes = {row["checksum"] for row in gallery}
    with path.open(newline="", encoding="utf-8") as stream:
        for row in csv.DictReader(stream):
            group = row["group_id"]
            if row["split"] != "test" or not group or group in development_groups or row["plate_id"] in development_groups:
                raise ValueError("Use held-out test plates and groups absent from development.")
            if not row["reference_provenance"].strip():
                raise ValueError("Describe independent reference provenance for every row.")
            numbers = [float(row[key]) for key in ("center_x_px", "center_y_px", "diameter_px")]
            if not np.all(np.isfinite(numbers)) or min(numbers[:2]) < 0 or numbers[2] <= 0:
                raise ValueError("Reference geometry is invalid.")
            plate = row["plate_id"]
            identity = (group, row["filename"], row["image_sha256"])
            if not plate or plate_groups.setdefault(plate, identity) != identity:
                raise ValueError("A plate must have one group and one versioned image.")
            center_key = (plate, *numbers[:2])
            if center_key in seen_centers:
                raise ValueError("A plate cannot repeat a reference disk center.")
            seen_centers.add(center_key)
            grouped[(group, plate, row["filename"])].append(row)
            upstream_groups.add(group)
    if not grouped:
        raise ValueError("The supplied reference CSV has no eligible rows.")

    pairs, failures = [], []
    plate_stats = []
    total = sum(map(len, grouped.values()))
    for (group, plate, filename), reference in sorted(grouped.items()):
        asset = image_root / filename
        if not asset.resolve().is_relative_to(image_root.resolve()):
            raise ValueError("Reference image paths must stay inside --image-dir.")
        payload = asset.read_bytes()
        checksum = hashlib.sha256(payload).hexdigest()
        if checksum in development_hashes or any(row["image_sha256"] != checksum for row in reference):
            raise ValueError("Image checksum mismatch or exact duplicate of a development asset.")
        digest.update(payload)
        predictions = analyze(payload)
        if any(float(row["center_x_px"]) >= predictions.image_width or float(row["center_y_px"]) >= predictions.image_height
               for row in reference):
            raise ValueError("Reference centers must be in decoded original image coordinates.")
        matched = match_centers(reference, predictions.disks, tolerance)
        plate_pairs = []
        for index, row in enumerate(reference):
            disk = matched.get(index)
            if disk is None or disk.diameter_px is None:
                failures.append({"plate": plate, "reason": "center unmatched" if disk is None else "zone abstained"})
                continue
            plate_pairs.append({"plate": plate, "group": group, "predicted": disk.diameter_px,
                                "reference": float(row["diameter_px"]), "status": disk.status})
        pairs.extend(plate_pairs)
        plate_stats.append({"plate": plate, "group": group, "matched_count": len(plate_pairs),
                            "reference_count": len(reference), **summarize(plate_pairs)})
    for filename in ("vision.py", "quality.py", "calibration.py", "schemas.py"):
        digest.update((ROOT / "backend/app" / filename).read_bytes())
    digest.update((ROOT / "backend/requirements.lock").read_bytes())
    digest.update(Path(__file__).read_bytes())
    digest.update(str(tolerance).encode())
    return {
        "status": "available", "run_id": digest.hexdigest()[:16], "engine_version": ENGINE_VERSION,
        "reference_plate_count": len(grouped), "reference_group_count": len(upstream_groups),
        "reference_measurement_count": total, "matched_count": len(pairs), "abstention_count": len(failures),
        "excluded_count": 0, "coverage": len(pairs) / total, "unit": "px", "matching_tolerance_px": tolerance,
        "reference_provenance": "; ".join(sorted({r["reference_provenance"] for rows in grouped.values() for r in rows})),
        "pairs": pairs, "failures": failures, "plate_statistics": plate_stats, **summarize(pairs),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--references", type=Path)
    parser.add_argument("--image-dir", type=Path)
    parser.add_argument("--center-tolerance-px", type=float)
    parser.add_argument("--output", type=Path, default=ROOT / "reports/metrics.json")
    args = parser.parse_args()
    if args.references and (not args.image_dir or not args.center_tolerance_px
                            or not np.isfinite(args.center_tolerance_px) or args.center_tolerance_px <= 0):
        parser.error("Supply an image directory and a positive, audited center tolerance for numeric runs.")
    metrics = evaluate(args.references, args.image_dir, args.center_tolerance_px) if args.references else UNAVAILABLE
    args.output.write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in metrics.items() if k not in ("pairs", "failures", "plate_statistics")}, indent=2))
