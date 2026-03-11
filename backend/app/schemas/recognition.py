from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

from app.models.enums import ScanResultType
from app.schemas.common import ApiSchema


class QualityMetrics(BaseModel):
    blur_score: float
    brightness: float
    face_size_px: float | None = None
    pose_score: float | None = None
    reasons: list[str]


class PrecheckResponse(ApiSchema):
    valid: bool
    liveness_score: float
    quality: QualityMetrics
    reason: str | None = None


class RecognitionMatchedPerson(ApiSchema):
    id: UUID
    full_name: str
    nickname: str | None
    thumbnail_path: str | None = None


class RecognitionScanResponse(ApiSchema):
    result_type: ScanResultType
    confidence_score: float | None = None
    liveness_score: float | None = None
    reason: str | None = None
    matched_person: RecognitionMatchedPerson | None = None
    timestamp: datetime
    scan_log_id: UUID
    review: dict | None = None


class RecognitionPublicSettings(ApiSchema):
    require_live_capture: bool
    min_face_size: int
    max_image_size_mb: int
    challenge_mode: str

