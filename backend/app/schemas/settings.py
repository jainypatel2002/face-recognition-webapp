from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.common import ApiSchema


class SettingsResponse(ApiSchema):
    threshold_match: float
    threshold_duplicate: float
    threshold_liveness: float
    max_image_size_mb: int
    min_face_size: int
    require_live_capture: bool
    store_scan_captures: bool
    review_debug_enabled: bool
    updated_at: datetime


class SettingsUpdateRequest(BaseModel):
    threshold_match: float | None = Field(default=None, ge=0, le=1)
    threshold_duplicate: float | None = Field(default=None, ge=0, le=1)
    threshold_liveness: float | None = Field(default=None, ge=0, le=1)
    max_image_size_mb: int | None = Field(default=None, ge=1, le=20)
    min_face_size: int | None = Field(default=None, ge=64, le=512)
    require_live_capture: bool | None = None
    store_scan_captures: bool | None = None
    review_debug_enabled: bool | None = None

