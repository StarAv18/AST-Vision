import csv
from pathlib import Path
from types import SimpleNamespace

import pytest

from scripts.evaluate import evaluate, match_centers, summarize


def test_signed_error_summary_and_empty_state():
    result = summarize([{"reference": 100, "predicted": 102}, {"reference": 80, "predicted": 76}])
    assert result == {"mae": 3.0, "rmse": pytest.approx(10 ** .5), "bias": -1.0}
    assert summarize([]) == {"mae": None, "rmse": None, "bias": None}


def test_geometry_matching_is_one_to_one_and_respects_distance():
    rows = [{"center_x_px": 1, "center_y_px": 0}, {"center_x_px": 5, "center_y_px": 0},
            {"center_x_px": 50, "center_y_px": 0}]
    disks = [SimpleNamespace(center=SimpleNamespace(x=x, y=0)) for x in (2, 7)]
    matched = match_centers(rows, disks, 3)
    assert matched == {0: disks[0], 1: disks[1]}


def test_gallery_group_cannot_be_reused_as_test(tmp_path: Path):
    reference = tmp_path / "references.csv"
    with reference.open("w", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["group_id", "plate_id", "split"])
        writer.writerow(["astimp-604", "example", "test"])
    with pytest.raises(ValueError, match="held-out"):
        evaluate(reference, tmp_path, 3)
