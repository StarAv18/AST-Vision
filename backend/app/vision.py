"""CPU-only geometric analysis. No reference labels or constants for sample centers."""
from dataclasses import dataclass
from functools import lru_cache
from math import hypot, pi
from time import perf_counter
from uuid import uuid4

import cv2
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks

from .calibration import resolve_scale, to_mm
from .config import ENGINE_VERSION
from .quality import assess_quality, decode_image, plate_mask, preprocess
from .schemas import Analysis, CalibrationInput, Circle, Disk, Evidence, Point

cv2.setNumThreads(1)


@dataclass(frozen=True)
class Candidate:
    x: float
    y: float
    radius: float
    score: float


@lru_cache(maxsize=1)
def angles():
    theta = np.linspace(0, 2 * pi, 96, endpoint=False, dtype=np.float32)
    return np.cos(theta)[:, None], np.sin(theta)[:, None]


def polar(image: np.ndarray, x: float, y: float, radii: np.ndarray) -> np.ndarray:
    cos, sin = angles()
    xmap = (x + cos * radii).astype(np.float32)
    ymap = (y + sin * radii).astype(np.float32)
    return cv2.remap(image, xmap, ymap, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def disk_candidates(gray: np.ndarray, mask: np.ndarray) -> list[Candidate]:
    short = min(gray.shape)
    minimum = max(3, round(short * 0.009))
    maximum = max(minimum + 2, round(short * 0.055))
    smooth = cv2.GaussianBlur(gray, (5, 5), 0.9)
    contrast = cv2.createCLAHE(clipLimit=2, tileGridSize=(8, 8)).apply(smooth)
    raw = []
    for percentile in (87, 94, 98):
        level = max(130, float(np.percentile(smooth[mask > 0], percentile)))
        binary = cv2.threshold(smooth, level, 255, cv2.THRESH_BINARY)[1] & mask
        contours = cv2.findContours(binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]
        for contour in contours:
            area = cv2.contourArea(contour)
            perimeter = cv2.arcLength(contour, True)
            if perimeter <= 0 or 4 * pi * area / perimeter ** 2 < 0.59:
                continue
            (x, y), r = cv2.minEnclosingCircle(contour)
            if minimum <= r <= maximum and area / (pi * r * r) > 0.62:
                raw.append((x, y, r))
    circles = cv2.HoughCircles(
        contrast, cv2.HOUGH_GRADIENT, dp=1.2, minDist=2 * minimum, param1=100, param2=22,
        minRadius=minimum, maxRadius=maximum,
    )
    if circles is not None:
        raw.extend(circles[0])
    credible = []
    for x, y, r in raw:
        ix, iy = round(float(x)), round(float(y))
        if not (0 <= iy < mask.shape[0] and 0 <= ix < mask.shape[1] and mask[iy, ix]):
            continue
        inner, near, far = np.array([0.64, 0.86, 1.19], dtype=np.float32) * r
        if np.mean(polar(mask, x, y, np.array([far], dtype=np.float32)) > 220) < 0.94:
            continue
        samples = polar(smooth, x, y, np.array([inner, near, far], dtype=np.float32)).astype(np.float32)
        difference = (samples[:, 0] + samples[:, 1]) / 2 - samples[:, 2]
        edge = float(np.median(difference))
        support = float(np.mean(difference >= 9))
        bright = float(np.percentile(samples[:, 0], 60))
        if edge >= 10 and support >= 0.56 and bright >= 135:
            credible.append(Candidate(float(x), float(y), float(r), edge * support))
    kept = []
    for candidate in sorted(credible, key=lambda item: -item.score):
        if all(hypot(candidate.x - other.x, candidate.y - other.y)
               > 1.35 * max(candidate.radius, other.radius) for other in kept):
            kept.append(candidate)
    if len(kept) >= 4:
        typical = float(np.median([item.radius for item in kept[:24]]))
        kept = [item for item in kept if 0.55 * typical <= item.radius <= 1.6 * typical]
    return sorted(kept[:80], key=lambda item: (round(item.y / 6), item.x))


def estimate_zone(gray: np.ndarray, mask: np.ndarray, disk: Candidate, disks: list[Candidate],
                  factor: float) -> tuple[float | None, list[str], Evidence | None]:
    h, w = gray.shape
    x, y, r = disk.x, disk.y, disk.radius
    frame_distance = min(x, y, w - 1 - x, h - 1 - y)
    if frame_distance < r * 1.65:
        return None, ["edge_clipped", "uncertain_boundary"], None
    start = max(2, round(r * 1.55))
    stop = min(300, round(r * 8), round(min(h, w) * 0.30))
    if stop < start + 9:
        return None, ["uncertain_boundary"], None

    radii = np.arange(start, stop, dtype=np.float32)
    samples = polar(gray, x, y, radii).astype(np.float32)
    smooth = gaussian_filter1d(samples, sigma=1.35, axis=1)
    slopes = np.gradient(smooth, axis=1)
    valid = polar(mask, x, y, radii) > 220
    cos, sin = angles()
    px, py = x + cos * radii, y + sin * radii
    valid &= (px >= 2) & (px < w - 2) & (py >= 2) & (py < h - 2)
    occluded = np.zeros_like(valid)
    for other in disks:
        if other != disk:
            occluded |= (px - other.x) ** 2 + (py - other.y) ** 2 <= (other.radius * 1.25) ** 2
    usable = valid & ~occluded
    # Compute sign-specific evidence so bright-to-dark and dark-to-bright are both possible.
    positive = np.mean(np.where(usable, np.maximum(slopes, 0), 0), axis=0)
    negative = np.mean(np.where(usable, np.maximum(-slopes, 0), 0), axis=0)
    profile = np.maximum(positive, negative)
    peaks = find_peaks(profile, distance=max(5, round(r * 0.6)), prominence=0.45)[0]
    winners = []
    # A genuine transition should persist beyond the immediate edge.
    flank = max(4, min(8, round(r * 0.28)))
    for index in peaks:
        if index < flank + 2 or index + flank + 2 >= len(radii):
            continue
        direction = 1 if positive[index] >= negative[index] else -1
        band = slice(index - 2, index + 3)
        rays = np.max(np.where(usable[:, band], direction * slopes[:, band], 0), axis=1)
        inner = slice(index - flank - 2, index - flank + 1)
        outer = slice(index + flank, index + flank + 3)
        near_step = direction * (samples[:, index + 2:index + 4].mean(axis=1)
                                 - samples[:, index - 3:index - 1].mean(axis=1))
        sustained_step = direction * (samples[:, outer].mean(axis=1) - samples[:, inner].mean(axis=1))
        supported = ((rays >= 2.0) & usable[:, inner].all(axis=1) & usable[:, outer].all(axis=1)
                     & (sustained_step >= np.maximum(4.5, 0.45 * near_step)))
        support = float(supported.mean())
        contrast = float(np.where(supported, np.minimum(sustained_step, 40), 0).mean())
        coverage = float(np.mean(valid[:, index + 2]))
        if support >= 0.27 and contrast >= 4.5 and profile[index] >= 1.35:
            # Check all quarter-circle windows, including those that wrap at 360 degrees.
            quarter = supported.size // 4
            window = np.concatenate((supported, supported[:quarter - 1]))
            min_quarter_support = float(np.lib.stride_tricks.sliding_window_view(window, quarter).mean(axis=1).min())
            winners.append((float(profile[index]) * support, index, support, coverage, min_quarter_support))
    winners.sort(reverse=True)
    stride = max(1, len(radii) // 120)
    index = winners[0][1] if winners else int(np.argmax(profile))
    evidence = Evidence(
        angular_support=round(winners[0][2], 3) if winners else 0,
        edge_strength=round(float(profile[index]), 3),
        radius_px=[round(float(value / factor), 2) for value in radii[::stride]],
        radial_edge=[round(float(value), 3) for value in profile[::stride]],
    )
    if not winners:
        return None, ["uncertain_boundary"], evidence
    score, index, support, coverage, min_quarter_support = winners[0]
    radius = float(radii[index])
    flags = []
    if coverage < 0.94 or frame_distance <= radius + 2:
        return None, ["edge_clipped", "uncertain_boundary"], evidence
    competing_edge = len(winners) > 1 and winners[1][0] >= 0.73 * score
    if support < 0.65 or min_quarter_support < 0.30 or competing_edge:
        flags.append("uncertain_boundary")
    if any(other != disk and hypot(other.x - x, other.y - y) < radius + other.radius
           for other in disks):
        flags.extend(["overlap", "uncertain_boundary"])
    return radius, list(dict.fromkeys(flags)), evidence


def analyze(data: bytes, reference: CalibrationInput | None = None) -> Analysis:
    start = perf_counter()
    original = decode_image(data)
    width, height = original.size
    rgb, gray, factor = preprocess(original)
    mask, perspective = plate_mask(gray)
    flags = assess_quality(rgb, gray, mask, perspective)
    calibration = resolve_scale(reference, width, height, perspective)
    if calibration.mm_per_px is None:
        flags.append("missing_scale")
    candidates = disk_candidates(gray, mask)
    disks = []
    for index, candidate in enumerate(candidates, 1):
        radius, local_flags, evidence = estimate_zone(gray, mask, candidate, candidates, factor)
        center = Point(x=round(candidate.x / factor, 3), y=round(candidate.y / factor, 3))
        zone = Circle(center=center, radius_px=round(radius / factor, 3)) if radius else None
        diameter = round(2 * zone.radius_px, 3) if zone else None
        status = "accepted"
        if not zone:
            status = "abstained"
        elif local_flags or set(flags) - {"missing_scale"}:
            status = "review_required"
        disks.append(Disk(
            id=f"D{index:02}", center=center, disk_radius_px=round(candidate.radius / factor, 3),
            status=status, zone_geometry=zone, diameter_px=diameter, diameter_mm=to_mm(diameter, calibration),
            quality_flags=local_flags, method="contour/Hough + sustained radial edge", evidence=evidence,
        ))
    for i, first in enumerate(disks):
        for second in disks[i + 1:]:
            if first.zone_geometry and second.zone_geometry:
                distance = hypot(first.center.x - second.center.x, first.center.y - second.center.y)
                if distance < first.zone_geometry.radius_px + second.zone_geometry.radius_px:
                    for disk in (first, second):
                        if "overlap" not in disk.quality_flags:
                            disk.quality_flags.append("overlap")
                        disk.status = "review_required"
    warnings = []
    if not disks:
        warnings.append("No disk candidates were supported by the image.")
    if disks and any(disk.status != "accepted" for disk in disks):
        warnings.append("Review flagged estimates and abstentions before exporting.")
    if calibration.status == "review_required":
        warnings.append("The plate appears tilted. Millimetres were withheld.")
    return Analysis(
        analysis_id=uuid4().hex, engine_version=ENGINE_VERSION, image_width=width, image_height=height,
        duration_ms=round((perf_counter() - start) * 1000, 1), calibration=calibration,
        image_quality_flags=flags, disks=disks, warnings=warnings,
    )
