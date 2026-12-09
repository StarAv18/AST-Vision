"""Image decoding and global quality heuristics."""
from io import BytesIO

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from .config import MAX_PIXELS

FORMATS = {"JPEG", "PNG", "WEBP"}
WORK_SIZE = 1050


class ImageError(ValueError):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code


def decode_image(data: bytes) -> Image.Image:
    try:
        with Image.open(BytesIO(data)) as source:
            if source.format not in FORMATS or getattr(source, "is_animated", False):
                raise ImageError(415, "unsupported_format", "Use a still JPEG, PNG or WebP image.")
            if source.width * source.height > MAX_PIXELS:
                raise ImageError(413, "pixel_limit", "The image exceeds 20 megapixels.")
            if min(source.size) < 64:
                raise ImageError(422, "image_too_small", "Both image dimensions must be at least 64 pixels.")
            oriented = ImageOps.exif_transpose(source)
            if "A" in oriented.getbands() or "transparency" in oriented.info:
                rgba = oriented.convert("RGBA")
                return Image.alpha_composite(Image.new("RGBA", rgba.size, (31, 39, 43, 255)), rgba).convert("RGB")
            return oriented.convert("RGB")
    except Image.DecompressionBombError as error:
        raise ImageError(413, "pixel_limit", "The image exceeds 20 megapixels.") from error
    except (UnidentifiedImageError, OSError, SyntaxError, OverflowError) as error:
        signatures = (b"\xff\xd8", b"\x89PNG\r\n\x1a\n")
        is_webp = data[:4] == b"RIFF" and data[8:12] == b"WEBP"
        if data.startswith(signatures) or is_webp or not data:
            raise ImageError(422, "invalid_image", "The image data could not be decoded.") from error
        raise ImageError(415, "unsupported_format", "Use a still JPEG, PNG or WebP image.") from error


def preprocess(rgb: Image.Image) -> tuple[np.ndarray, np.ndarray, float]:
    factor = min(1.0, WORK_SIZE / max(rgb.size))
    if factor < 1:
        rgb = rgb.resize(tuple(max(1, round(length * factor)) for length in rgb.size), Image.Resampling.LANCZOS)
    image = np.array(rgb)
    gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
    return image, gray, factor


def plate_mask(gray: np.ndarray) -> tuple[np.ndarray, bool]:
    """Use a large, closed elliptical or rounded rectangular rim when supported."""
    smoothed = cv2.GaussianBlur(gray, (7, 7), 1.6)
    h, w = gray.shape
    mask = np.full(gray.shape, 255, dtype=np.uint8)
    for foreground in (cv2.THRESH_BINARY, cv2.THRESH_BINARY_INV):
        binary = cv2.threshold(smoothed, 0, 255, foreground | cv2.THRESH_OTSU)[1]
        contours = cv2.findContours(binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]
        for contour in sorted(contours, key=cv2.contourArea, reverse=True)[:5]:
            area = cv2.contourArea(contour)
            if len(contour) < 12 or not (0.22 < area / (h * w) < 0.85):
                continue
            x, y, cw, ch = cv2.boundingRect(contour)
            if min(x, y, w - x - cw, h - y - ch) <= 1:
                continue
            (_, _), (rect_width, rect_height), _ = cv2.minAreaRect(contour)
            hull = cv2.contourArea(cv2.convexHull(contour))
            rectangle_area = rect_width * rect_height
            if rectangle_area > 0 and hull > 0 and area / rectangle_area > 0.88 and area / hull > 0.93:
                rim = np.zeros_like(mask)
                cv2.drawContours(rim, [contour], -1, 255, -1)
                # Inset the measurement region to avoid bright rectangular edge reflections.
                margin = max(3, round(min(rect_width, rect_height) * 0.019))
                kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * margin + 1, 2 * margin + 1))
                return cv2.erode(rim, kernel), False
            center, axes, angle = cv2.fitEllipse(contour)
            ellipse_area = np.pi * axes[0] * axes[1] / 4
            if ellipse_area <= 0 or not 0.87 < area / ellipse_area < 1.1:
                continue
            ellipse = np.zeros_like(mask)
            cv2.ellipse(ellipse, (center, tuple(a * 0.97 for a in axes), angle), 255, -1)
            contour_mask = np.zeros_like(mask)
            cv2.drawContours(contour_mask, [contour], -1, 255, -1)
            overlap = np.count_nonzero(ellipse & contour_mask) / np.count_nonzero(ellipse | contour_mask)
            if overlap >= 0.87:
                return ellipse, min(axes) / max(axes) < 0.86
    return mask, False


def assess_quality(image: np.ndarray, gray: np.ndarray, mask: np.ndarray, perspective: bool) -> list[str]:
    values = gray[mask > 0]
    flags = []
    if float(np.percentile(values, 90) - np.percentile(values, 10)) < 24:
        flags.append("low_contrast")
    if float(cv2.Laplacian(gray, cv2.CV_32F)[mask > 0].var()) < 15:
        flags.append("blur")
    saturated = (image.min(axis=2) >= 249) & (mask > 0)
    if np.count_nonzero(saturated) / values.size > 0.06:
        flags.append("glare")
    if perspective:
        flags.append("perspective")
    return flags
