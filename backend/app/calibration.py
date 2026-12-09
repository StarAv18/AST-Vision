from math import hypot

from .schemas import Calibration, CalibrationInput


def resolve_scale(reference: CalibrationInput | None, width: int, height: int,
                  perspective: bool) -> Calibration:
    if reference is None:
        return Calibration(status="pixel_only")
    if not reference.source.strip():
        raise ValueError("Enter the source of your verified scale reference.")
    if reference.reference_px > hypot(width, height):
        raise ValueError("The pixel reference exceeds the image diagonal.")
    return Calibration(
        status="review_required" if perspective else "verified",
        source=reference.source.strip(),
        reference_mm=reference.reference_mm,
        reference_px=reference.reference_px,
        mm_per_px=None if perspective else reference.reference_mm / reference.reference_px,
    )


def to_mm(diameter_px: float | None, calibration: Calibration) -> float | None:
    if diameter_px is None or calibration.mm_per_px is None or calibration.status != "verified":
        return None
    return round(diameter_px * calibration.mm_per_px, 4)
