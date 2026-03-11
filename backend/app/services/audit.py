from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import Request
from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog
from app.models.enrollment_log import EnrollmentLog
from app.models.enums import AuditEventType, EnrollmentActionType, ScanResultType
from app.models.scan_log import ScanLog
from app.models.user import User


def _request_meta(request: Request | None) -> dict[str, Any]:
    if not request:
        return {}
    return {
        "ip_address": request.client.host if request.client else None,
        "request_id": getattr(request.state, "request_id", None),
        "user_agent": request.headers.get("user-agent"),
    }


def log_scan(
    db: Session,
    *,
    actor: User | None,
    request: Request | None,
    result_type: ScanResultType,
    confidence_score: float | None,
    liveness_score: float | None,
    rejection_reason: str | None,
    matched_person_id: str | None,
    capture_storage_path: str | None,
) -> ScanLog:
    meta = _request_meta(request)
    scan_log = ScanLog(
        scanned_by=actor.id if actor else None,
        matched_person_id=matched_person_id,
        result_type=result_type,
        confidence_score=confidence_score,
        liveness_score=liveness_score,
        rejection_reason=rejection_reason,
        capture_storage_path=capture_storage_path,
        request_id=meta.get("request_id"),
        source_ip=meta.get("ip_address"),
        captured_at=datetime.now(timezone.utc),
    )
    db.add(scan_log)
    db.flush()
    return scan_log


def log_enrollment(
    db: Session,
    *,
    person_id: str | None,
    action_type: EnrollmentActionType,
    actor: User | None,
    metadata_json: dict[str, Any],
) -> EnrollmentLog:
    record = EnrollmentLog(
        person_id=person_id,
        action_type=action_type,
        performed_by=actor.id if actor else None,
        metadata_json=metadata_json,
    )
    db.add(record)
    db.flush()
    return record


def log_audit(
    db: Session,
    *,
    event_type: AuditEventType,
    entity_type: str,
    entity_id: str | None,
    success: bool,
    actor: User | None,
    request: Request | None,
    metadata_json: dict[str, Any] | None = None,
) -> AuditLog:
    meta = _request_meta(request)
    record = AuditLog(
        actor_user_id=actor.id if actor else None,
        event_type=event_type,
        entity_type=entity_type,
        entity_id=entity_id,
        success=success,
        metadata_json=metadata_json or {},
        ip_address=meta.get("ip_address"),
        request_id=meta.get("request_id"),
    )
    db.add(record)
    db.flush()
    return record

