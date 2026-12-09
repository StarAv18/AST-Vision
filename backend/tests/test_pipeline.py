from io import BytesIO
from pathlib import Path

import cv2
import numpy as np
import pytest
from PIL import Image
from pydantic import ValidationError

from backend.app.calibration import resolve_scale, to_mm
from backend.app.quality import decode_image
from backend.app.schemas import CalibrationInput
from backend.app.vision import Candidate, analyze, estimate_zone

ROOT = Path(__file__).resolve().parents[2]


def geometry_image(zones=((208, 210, 62),), disks=((208, 210, 14),), fmt="PNG") -> bytes:
    """Synthetic software test, independent from all gallery images."""
    image = np.full((420, 420, 3), 148, np.uint8)
    for x, y, r in zones:
        cv2.circle(image, (x, y), r, (82, 82, 82), -1, cv2.LINE_AA)
    for x, y, r in disks:
        cv2.circle(image, (x, y), r, (240, 240, 240), -1, cv2.LINE_AA)
    out = BytesIO()
    Image.fromarray(image).save(out, fmt)
    return out.getvalue()


def test_scale_and_units():
    reference = CalibrationInput(reference_mm=10, reference_px=100, source="Verified ruler", verified=True)
    assert resolve_scale(None, 400, 400, False).status == "pixel_only"
    verified = resolve_scale(reference, 400, 400, False)
    assert verified.mm_per_px == 0.1
    assert to_mm(140, verified) == 14
    assert to_mm(None, verified) is None
    tilted = resolve_scale(reference, 400, 400, True)
    assert tilted.status == "review_required"
    assert to_mm(140, tilted) is None
    with pytest.raises(ValueError):
        resolve_scale(reference, 64, 64, False)


@pytest.mark.parametrize("length", [0, -1, float("inf"), float("nan")])
def test_invalid_reference(length):
    with pytest.raises(ValidationError):
        CalibrationInput(reference_mm=length, reference_px=100, source="Scale marker", verified=True)


def test_synthetic_disk_and_zone_are_separate_and_repeatable():
    data = geometry_image()
    result = analyze(data)
    repeat = analyze(data)
    assert len(result.disks) == 1
    disk = result.disks[0]
    assert disk.center.x == pytest.approx(208, abs=3)
    assert disk.center.y == pytest.approx(210, abs=3)
    assert disk.disk_radius_px == pytest.approx(14, abs=3)
    assert disk.diameter_px == pytest.approx(124, abs=8)
    assert disk.diameter_mm is None
    assert disk.evidence.angular_support > 0.65
    assert result.disks == repeat.disks
    assert result.analysis_id != repeat.analysis_id


def test_weak_edge_abstains_and_clipped_radius_is_flagged():
    weak = analyze(geometry_image(zones=()))
    assert weak.disks and weak.disks[0].status == "abstained"
    assert weak.disks[0].diameter_px is None
    assert weak.disks[0].zone_geometry is None
    data = geometry_image(zones=((37, 210, 65),), disks=((37, 210, 14),))
    gray = np.array(decode_image(data).convert("L"))
    disk = Candidate(37, 210, 14, 1)
    radius, flags, _ = estimate_zone(gray, np.full_like(gray, 255), disk, [disk], 1)
    assert radius is None
    assert "edge_clipped" in flags


def test_overlap_with_neighboring_disk_has_review_flag():
    disks = (Candidate(170, 210, 13, 1), Candidate(227, 210, 13, 1))
    data = geometry_image(zones=((170, 210, 80),), disks=((170, 210, 13), (227, 210, 13)))
    gray = np.array(decode_image(data).convert("L"))
    radius, flags, _ = estimate_zone(gray, np.full_like(gray, 255), disks[0], list(disks), 1)
    assert radius == pytest.approx(80, abs=4)
    assert "overlap" in flags


def test_exif_orientation_and_webp():
    exif = Image.Exif()
    exif[274] = 6
    data = BytesIO()
    Image.new("RGB", (100, 70), "grey").save(data, "JPEG", exif=exif)
    assert decode_image(data.getvalue()).size == (70, 100)
    webp = analyze(geometry_image(fmt="WEBP"))
    assert webp.image_width == 420
    assert webp.disks


def test_real_amber_geometry_smoke():
    """Visual tolerance around an obvious upper-left disk, for regression only."""
    result = analyze((ROOT / "data/samples/amber-grid.jpg").read_bytes())
    assert result.image_width > 1000
    assert 13 <= len(result.disks) <= 21
    disk = min(result.disks, key=lambda d: (d.center.x - 225) ** 2 + (d.center.y - 260) ** 2)
    assert 130 <= disk.center.x <= 290
    assert 125 <= disk.center.y <= 365
    assert 10 <= disk.disk_radius_px <= 42
    assert any(disk.diameter_px for disk in result.disks)


@pytest.mark.parametrize(
    ("fixture", "expected_diameter"),
    [("synthetic-edge-with-reflection.png", 152), ("synthetic-reflection-only.png", None)],
)
def test_narrow_reflection_is_not_a_sustained_boundary(fixture, expected_diameter):
    result = analyze((ROOT / "tests/fixtures" / fixture).read_bytes())
    assert len(result.disks) == 1
    disk = result.disks[0]
    if expected_diameter is None:
        assert disk.status == "abstained"
        assert disk.zone_geometry is None
    else:
        assert disk.diameter_px == pytest.approx(expected_diameter, abs=4)


@pytest.mark.parametrize("gap_angle", [None, 0, 23, 173])
def test_boundary_support_must_extend_around_the_disk(gap_angle):
    y, x = np.indices((420, 420), dtype=float)
    distance = np.hypot(x - 208, y - 210)
    inside = distance < 62
    if gap_angle is not None:
        angles = np.degrees(np.arctan2(y - 210, x - 208))
        relative = (angles - gap_angle + 180) % 360 - 180
        inside &= np.abs(relative) > 45
    gray = np.full(distance.shape, 148, dtype=np.uint8)
    gray[inside] = 96
    gray[distance < 14] = 241
    data = BytesIO()
    Image.fromarray(gray).save(data, "PNG")

    result = analyze(data.getvalue())
    assert len(result.disks) == 1
    disk = result.disks[0]
    assert disk.diameter_px == pytest.approx(124, abs=4)
    assert disk.evidence.angular_support > 0.65
    assert ("uncertain_boundary" in disk.quality_flags) == (gap_angle is not None)
