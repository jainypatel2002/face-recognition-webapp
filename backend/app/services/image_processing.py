from __future__ import annotations

import io
from dataclasses import dataclass

import cv2
import numpy as np
from fastapi import UploadFile
from PIL import Image, ImageOps, ImageStat

from app.core.exceptions import ApiError


ALLOWED_SIGNATURES = {
    b"\xff\xd8\xff": "image/jpeg",
    b"\x89PNG\r\n\x1a\n": "image/png",
    b"RIFF": "image/webp",
}


@dataclass
class ProcessedImage:
    image: np.ndarray
    normalized_bytes: bytes
    mime_type: str
    width: int
    height: int
    brightness: float
    blur_score: float


class ImageProcessor:
    def __init__(self, *, max_size_mb: int) -> None:
        self.max_size_bytes = max_size_mb * 1024 * 1024

    @staticmethod
    def _sniff_mime(data: bytes) -> str | None:
        for signature, mime in ALLOWED_SIGNATURES.items():
            if data.startswith(signature):
                return mime
        if data.startswith(b"RIFF") and b"WEBP" in data[:16]:
            return "image/webp"
        return None

    async def read_upload(self, file: UploadFile) -> ProcessedImage:
        payload = await file.read()
        if not payload:
            raise ApiError("Empty file upload")
        if len(payload) > self.max_size_bytes:
            raise ApiError("Image exceeds maximum allowed size")

        sniffed_mime = self._sniff_mime(payload)
        if not sniffed_mime:
            raise ApiError("Unsupported image file signature")

        try:
            source = Image.open(io.BytesIO(payload))
            source.load()
        except Exception as exc:
            raise ApiError("Unable to decode image") from exc

        normalized = ImageOps.exif_transpose(source).convert("RGB")
        width, height = normalized.size
        brightness = float(ImageStat.Stat(normalized.convert("L")).mean[0])

        output = io.BytesIO()
        normalized.save(output, format="JPEG", quality=92, optimize=True)
        normalized_bytes = output.getvalue()

        image_np = np.array(normalized)
        gray = cv2.cvtColor(image_np, cv2.COLOR_RGB2GRAY)
        blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())

        return ProcessedImage(
            image=image_np,
            normalized_bytes=normalized_bytes,
            mime_type=sniffed_mime,
            width=width,
            height=height,
            brightness=brightness,
            blur_score=blur_score,
        )

