from __future__ import annotations

from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.audit_log import AuditLog
from app.models.enrollment_log import EnrollmentLog
from app.models.enums import UserRole
from app.models.person import Person
from app.models.scan_log import ScanLog
from app.models.user import User
from app.schemas.logs import AuditLogResponse, EnrollmentLogResponse, ScanLogResponse

router = APIRouter(prefix="/logs", tags=["logs"])


@router.get("/scans", response_model=dict)
def scan_logs(
    person_id: UUID | None = None,
    result_type: str | None = None,
    from_date: datetime | None = Query(default=None),
    to_date: datetime | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
) -> dict:
    query = select(ScanLog, Person.full_name, User.email).outerjoin(Person, ScanLog.matched_person_id == Person.id).outerjoin(User, ScanLog.scanned_by == User.id)
    if person_id:
        query = query.where(ScanLog.matched_person_id == person_id)
    if result_type:
        query = query.where(ScanLog.result_type == result_type)
    if from_date:
        query = query.where(ScanLog.created_at >= from_date)
    if to_date:
        query = query.where(ScanLog.created_at <= to_date)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.execute(query.order_by(ScanLog.created_at.desc()).offset(offset).limit(limit)).all()
    items = [
        ScanLogResponse(
            id=scan.id,
            result_type=scan.result_type,
            confidence_score=scan.confidence_score,
            liveness_score=scan.liveness_score,
            rejection_reason=scan.rejection_reason,
            matched_person_id=scan.matched_person_id,
            matched_person_name=person_name,
            scanned_by_email=user_email,
            created_at=scan.created_at,
        )
        for scan, person_name, user_email in rows
    ]
    return {"items": items, "total": total}


@router.get("/enrollments", response_model=dict)
def enrollment_logs(
    person_id: UUID | None = None,
    from_date: datetime | None = Query(default=None),
    to_date: datetime | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
) -> dict:
    query = select(EnrollmentLog, Person.full_name, User.email).outerjoin(Person, EnrollmentLog.person_id == Person.id).outerjoin(User, EnrollmentLog.performed_by == User.id)
    if person_id:
        query = query.where(EnrollmentLog.person_id == person_id)
    if from_date:
        query = query.where(EnrollmentLog.created_at >= from_date)
    if to_date:
        query = query.where(EnrollmentLog.created_at <= to_date)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.execute(query.order_by(EnrollmentLog.created_at.desc()).offset(offset).limit(limit)).all()
    items = [
        EnrollmentLogResponse(
            id=record.id,
            person_id=record.person_id,
            person_name=person_name,
            action_type=record.action_type,
            performed_by_email=user_email,
            metadata_json=record.metadata_json,
            created_at=record.created_at,
        )
        for record, person_name, user_email in rows
    ]
    return {"items": items, "total": total}


@router.get("/admin", response_model=dict)
def admin_logs(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> dict:
    query = select(AuditLog, User.email).outerjoin(User, AuditLog.actor_user_id == User.id)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.execute(query.order_by(AuditLog.created_at.desc()).offset(offset).limit(limit)).all()
    items = [
        AuditLogResponse(
            id=record.id,
            event_type=record.event_type,
            actor_email=email,
            entity_type=record.entity_type,
            entity_id=record.entity_id,
            success=record.success,
            metadata_json=record.metadata_json,
            created_at=record.created_at,
        )
        for record, email in rows
    ]
    return {"items": items, "total": total}

