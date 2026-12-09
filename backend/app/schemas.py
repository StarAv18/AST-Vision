"""Public image-geometry contract. Coordinates are post-EXIF device pixels."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Flag = Literal["missing_scale", "low_contrast", "glare", "blur", "overlap", "edge_clipped",
               "uncertain_boundary", "perspective", "manual_edit"]
Status = Literal["accepted", "review_required", "abstained"]


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Point(Contract):
    x: float = Field(ge=0)
    y: float = Field(ge=0)


class Circle(Contract):
    kind: Literal["circle"] = "circle"
    center: Point
    radius_px: float = Field(gt=0)


class CalibrationInput(Contract):
    source: str = Field(min_length=3, max_length=180)
    reference_mm: float = Field(gt=0, le=10000)
    reference_px: float = Field(gt=0, le=100000)
    verified: Literal[True]


class Calibration(Contract):
    status: Literal["pixel_only", "verified", "review_required"]
    mm_per_px: float | None = Field(default=None, gt=0)
    source: str | None = Field(default=None, max_length=180)
    reference_mm: float | None = Field(default=None, gt=0)
    reference_px: float | None = Field(default=None, gt=0)


class Evidence(Contract):
    angular_support: float = Field(ge=0, le=1)
    edge_strength: float = Field(ge=0)
    radius_px: list[float] = Field(max_length=300)
    radial_edge: list[float] = Field(max_length=300)


class Disk(Contract):
    id: str = Field(pattern=r"^D\d{2,3}$")
    center: Point
    disk_radius_px: float = Field(gt=0)
    zone_geometry: Circle | None = None
    diameter_px: float | None = Field(default=None, gt=0)
    diameter_mm: float | None = Field(default=None, gt=0)
    status: Status
    quality_flags: list[Flag]
    method: str = Field(max_length=100)
    evidence: Evidence | None = None


class Analysis(Contract):
    analysis_id: str = Field(min_length=1, max_length=64)
    schema_version: Literal["1.0"] = "1.0"
    engine_version: str = Field(max_length=80)
    image_width: int = Field(gt=0, le=20000000)
    image_height: int = Field(gt=0, le=20000000)
    duration_ms: float = Field(ge=0)
    calibration: Calibration
    image_quality_flags: list[Flag]
    disks: list[Disk] = Field(max_length=80)
    warnings: list[str] = Field(max_length=20)


class Revision(Contract):
    disk_id: str = Field(pattern=r"^D\d{2,3}$")
    action: Literal["corrected", "rejected"]
    zone_geometry: Circle | None = None
    note: str = Field(default="", max_length=300)
    timestamp: str = Field(max_length=40)
    source: Literal["manual"] = "manual"

    @model_validator(mode="after")
    def validate_action(self):
        if (self.action == "corrected") != (self.zone_geometry is not None):
            raise ValueError("Corrected measurements require a circle. Rejected measurements omit it.")
        return self


class Report(Contract):
    analysis: Analysis
    revisions: list[Revision] = Field(max_length=80)
    source_id: str = Field(max_length=180)
