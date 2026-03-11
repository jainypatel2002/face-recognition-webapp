from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

from app.models.enums import AuditEventType, EnrollmentActionType, ScanResultType
from app.schemas.common import ApiSchema


class ScanLogResponse(ApiSchema):
    id: UUID
    result_type: ScanResultType
    confidence_score: float | None
    liveness_score: float | None
    rejection_reason: str | None
    matched_person_id: UUID | None
    matched_person_name: str | None
    scanned_by_email: str | None
    created_at: datetime


class EnrollmentLogResponse(ApiSchema):
    id: UUID
    person_id: UUID | None
    person_name: str | None
    action_type: EnrollmentActionType
    performed_by_email: str | None
    metadata_json: dict
    created_at: datetime


class AuditLogResponse(ApiSchema):
    id: UUID
    event_type: AuditEventType
    actor_email: str | None
    entity_type: str
    entity_id: str | None
    success: bool
    metadata_json: dict
    created_at: datetime


class PaginatedLogsResponse(ApiSchema):
    items: list[BaseModel]
    total: int

