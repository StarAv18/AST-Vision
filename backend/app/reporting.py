"""Render the original and reviewed image geometry into a research PDF."""
from datetime import datetime, timezone
from io import BytesIO
from math import isclose
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Flowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .calibration import to_mm
from .quality import decode_image
from .schemas import Circle, Report
from .config import ENGINE_VERSION

DISCLAIMER = "Research use only. Image geometry estimates require visual review."


def fits(circle: Circle, w: int, h: int) -> bool:
    x, y, r = circle.center.x, circle.center.y, circle.radius_px
    return x - r >= 0 and y - r >= 0 and x + r <= w and y + r <= h


def validate(report: Report, size: tuple[int, int]):
    analysis = report.analysis
    if (analysis.image_width, analysis.image_height) != size:
        raise ValueError("Image dimensions do not match the analysis.")
    if analysis.engine_version != ENGINE_VERSION:
        raise ValueError("Rerun analysis with the active engine version.")
    scale = analysis.calibration
    if scale.status == "verified":
        if not scale.source or not scale.reference_mm or not scale.reference_px or not scale.mm_per_px:
            raise ValueError("Verified scale fields are incomplete.")
        if "perspective" in analysis.image_quality_flags or not isclose(
            scale.reference_mm / scale.reference_px, scale.mm_per_px, rel_tol=1e-8
        ):
            raise ValueError("The reported scale is inconsistent.")
    elif scale.mm_per_px is not None:
        raise ValueError("An unverified scale cannot supply millimetres.")
    ids = set()
    for disk in analysis.disks:
        if disk.id in ids or disk.center.x >= size[0] or disk.center.y >= size[1]:
            raise ValueError("Disk identifiers and centers must be valid for this image.")
        ids.add(disk.id)
        geometry = disk.zone_geometry
        if (disk.status == "abstained") != (geometry is None):
            raise ValueError("An abstention must omit zone geometry.")
        if geometry is None:
            if disk.diameter_px is not None or disk.diameter_mm is not None:
                raise ValueError("A diameter requires zone geometry.")
            continue
        if not fits(geometry, *size):
            raise ValueError("Original zone geometry extends beyond the image.")
        if disk.diameter_px is None or not isclose(disk.diameter_px, 2 * geometry.radius_px, abs_tol=0.003):
            raise ValueError("Original pixel diameter does not match its geometry.")
        expected = to_mm(disk.diameter_px, scale)
        if expected is None and disk.diameter_mm is not None:
            raise ValueError("Millimetres require verified calibration.")
        if expected is not None and (disk.diameter_mm is None or not isclose(disk.diameter_mm, expected, abs_tol=0.001)):
            raise ValueError("Millimetre diameter does not match calibration.")
    seen = set()
    for revision in report.revisions:
        if revision.disk_id not in ids or revision.disk_id in seen:
            raise ValueError("Each revision must refer to a unique disk.")
        seen.add(revision.disk_id)
        try:
            if datetime.fromisoformat(revision.timestamp).utcoffset() is None:
                raise ValueError
        except ValueError as exc:
            raise ValueError("Revision timestamps must include a timezone.") from exc
        if revision.zone_geometry and not fits(revision.zone_geometry, *size):
            raise ValueError("Manual zone geometry extends beyond the image.")


class Plate(Flowable):
    def __init__(self, image, report: Report):
        Flowable.__init__(self)
        self.original_size = image.size
        image.thumbnail((1250, 1250))
        self.image = ImageReader(image)
        self.scale = min(440 / self.original_size[0], 280 / self.original_size[1])
        self.width, self.height = (length * self.scale for length in self.original_size)
        self.report = report

    def draw(self):
        self.canv.drawImage(self.image, 0, 0, self.width, self.height)
        revised = {r.disk_id: r for r in self.report.revisions}

        def outline(point, radius, color, dash=()):
            self.canv.setStrokeColor(color)
            self.canv.setDash(dash)
            self.canv.circle(point.x * self.scale, self.height - point.y * self.scale, radius * self.scale)

        for disk in self.report.analysis.disks:
            revision = revised.get(disk.id)
            original = disk.zone_geometry
            if original:
                color = colors.HexColor("#ffc96d" if disk.status == "review_required" else "#65f6bf")
                outline(original.center, original.radius_px, color, (2, 2) if revision else ())
            if revision and revision.zone_geometry:
                manual = revision.zone_geometry
                outline(manual.center, manual.radius_px, colors.HexColor("#84eaff"))
            outline(disk.center, disk.disk_radius_px, colors.white)
            self.canv.setFont("Helvetica-Bold", 7)
            self.canv.setFillColor(colors.white)
            self.canv.drawCentredString(disk.center.x * self.scale,
                                       self.height - (disk.center.y - disk.disk_radius_px) * self.scale + 2, disk.id)


def number(value):
    return "--" if value is None else f"{value:.2f}"


def make_pdf(data: bytes, report: Report) -> bytes:
    original = decode_image(data)
    validate(report, original.size)
    result = report.analysis
    scale = result.calibration
    revisions = {r.disk_id: r for r in report.revisions}
    output = BytesIO()
    styles = getSampleStyleSheet()
    small = styles["BodyText"]
    doc = SimpleDocTemplate(output, pagesize=A4, title="AST Vision research report",
                            author="AST Vision", leftMargin=44, rightMargin=44, topMargin=35, bottomMargin=35)
    story = [
        Paragraph("AST Vision research report", styles["Title"]),
        Paragraph(DISCLAIMER, small),
        Paragraph(f"Source {escape(report.source_id)} | Analysis {escape(result.analysis_id)} | Engine {result.engine_version}", small),
        Paragraph(f"Exported {datetime.now(timezone.utc).isoformat(timespec='seconds')}", small),
        Spacer(1, 8),
        Plate(original, report),
        Spacer(1, 7),
        Paragraph("Teal = accepted estimate. Amber = review. Cyan = manual circle. Dashed = original revised or rejected zone.", small),
        Paragraph(f"Calibration {scale.status} | mm/px {scale.mm_per_px if scale.mm_per_px is not None else '--'}"
                  f" | Source {escape(scale.source or '--')}", small),
        Paragraph("Image flags " + escape(", ".join(result.image_quality_flags) or "None"), small),
        Spacer(1, 8),
    ]
    rows = [["Disk", "Orig. px", "Orig. mm", "Rev. px", "Rev. mm", "Status"]]
    available = 0
    for disk in result.disks:
        revision = revisions.get(disk.id)
        revised_px = 2 * revision.zone_geometry.radius_px if revision and revision.zone_geometry else None
        active_px = revised_px if revision else disk.diameter_px
        available += active_px is not None
        rows.append([disk.id, number(disk.diameter_px), number(disk.diameter_mm), number(revised_px),
                     number(to_mm(revised_px, scale)), revision.action if revision else disk.status])
    table = Table(rows, repeatRows=1, colWidths=[45, 63, 63, 63, 63, 105])
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#184c40")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#edf5f1")]),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
    ]))
    story.extend([table, Spacer(1, 8),
                  Paragraph(f"Current measurable estimates {available} of {len(result.disks)} detected disks. "
                            "Abstained and rejected values are excluded. Review-required estimates can remain provisional.", small)])
    for disk in result.disks:
        revision = revisions.get(disk.id)
        flags = ", ".join(disk.quality_flags)
        if flags or revision:
            details = flags or "No disk flags"
            if revision:
                details += f" | manual_edit ({revision.action}) at {revision.timestamp}"
                if revision.note:
                    details += f" | {revision.note}"
            story.append(Paragraph(f"{disk.id} · {escape(details)}", small))
    story.extend(Paragraph(escape(warning), small) for warning in result.warnings)
    doc.build(story)
    return output.getvalue()
