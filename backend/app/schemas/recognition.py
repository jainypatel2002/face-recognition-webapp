from __future__ import annotations

from pydantic import BaseModel


class QualityMetrics(BaseModel):
    blur_score: float
    brightness: float
    face_size_px: float | None = None
    pose_score: float | None = None
    reasons: list[str]


class RecognitionServiceResponse(BaseModel):
    valid: bool
    reason: str | None = None
    quality: QualityMetrics
    liveness_score: float = 0.0
    liveness_reasons: list[str] = []
    embedding: list[float] | None = None
    normalized_image_base64: str
    mime_type: str
    width: int
    height: int
