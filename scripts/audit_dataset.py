"""Audit the exact distributed files and optionally inspect Dryad's public manifest."""
import argparse
import csv
import hashlib
import json
from collections import Counter
from pathlib import Path
from urllib.request import urlopen

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DRYAD = "https://datadryad.org"
DATASET = DRYAD + "/api/v2/datasets/doi%3A10.5061%2Fdryad.5dv41nsfj"


def audit():
    with (ROOT / "data/manifest.csv").open(newline="", encoding="utf-8") as handle:
        manifest = list(csv.DictReader(handle))
    records = []
    for row in manifest:
        path = ROOT / "data/samples" / row["filename"]
        payload = path.read_bytes()
        digest = hashlib.sha256(payload).hexdigest()
        if digest != row["checksum"]:
            raise ValueError(f"Hash mismatch for {row['asset_id']}")
        with Image.open(path) as image:
            record = {
                "asset_id": row["asset_id"], "plate_id": row["plate_id"],
                "size": list(image.size), "format": image.format,
                "sha256": digest, "exif_bytes": len(image.info.get("exif", b"")),
                "bytes": len(payload), "license": row["license"], "split": row["split"],
            }
            image.verify()
        records.append(record)
    hashes = Counter(r["sha256"] for r in records)
    return {
        "assets": records, "asset_count": len(records),
        "unique_plate_ids": len({r["plate_id"] for r in records}),
        "duplicate_files": sum(n - 1 for n in hashes.values()),
        "missing_isolate_ids": sum(not r["isolate_id"] for r in manifest),
        "verified_calibration_count": sum(bool(r["calibration_source"]) for r in manifest),
        "reference_count": sum(bool(r["reference_value"]) for r in manifest),
    }


def publisher_metadata():
    with urlopen(DATASET, timeout=25) as response:
        dataset = json.load(response)
    version_path = dataset["_links"]["stash:version"]["href"]
    with urlopen(DRYAD + version_path + "/files", timeout=25) as response:
        files = json.load(response)["_embedded"]["stash:files"]
    return {
        "identifier": dataset["identifier"], "title": dataset["title"], "license": dataset["license"],
        "version": dataset["versionNumber"], "publication_date": dataset["publicationDate"],
        "related_works": dataset["relatedWorks"],
        "file_manifest": [
            {"name": f["path"], "bytes": f["size"], "public_metadata": DRYAD + f["_links"]["self"]["href"]}
            for f in files
        ],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--dryad", action="store_true")
    args = parser.parse_args()
    output = audit()
    if args.dryad:
        output["dryad"] = publisher_metadata()
    print(json.dumps(output, indent=2))
