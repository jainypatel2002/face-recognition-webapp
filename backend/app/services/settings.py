from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.setting import Setting

settings = get_settings()


def get_or_create_settings(db: Session) -> Setting:
    record = db.get(Setting, 1)
    if record:
        return record
    record = Setting(
        id=1,
        threshold_match=settings.default_match_threshold,
        threshold_duplicate=settings.default_duplicate_threshold,
        threshold_liveness=settings.default_liveness_threshold,
        max_image_size_mb=settings.default_max_image_size_mb,
        min_face_size=settings.default_min_face_size,
        require_live_capture=True,
        store_scan_captures=True,
        review_debug_enabled=False,
    )
    db.add(record)
    db.flush()
    return record

