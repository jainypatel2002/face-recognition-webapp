from __future__ import annotations

from datetime import datetime, time, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.audit_log import AuditLog
from app.models.enrollment_log import EnrollmentLog
from app.models.enums import PersonStatus, ScanResultType, UserRole
from app.models.person import Person
from app.models.scan_log import ScanLog
from app.models.user import User
from app.schemas.dashboard import DashboardSummary
from app.schemas.logs import AuditLogResponse, EnrollmentLogResponse, ScanLogResponse

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary", response_model=DashboardSummary)
def dashboard_summary(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
) -> DashboardSummary:
    start_of_day = datetime.combine(datetime.now(timezone.utc).date(), time.min, tzinfo=timezone.utc)
    total_enrolled_people = db.scalar(select(func.count(Person.id)).where(Person.status != PersonStatus.ARCHIVED)) or 0
    scan_attempts_today = db.scalar(select(func.count(ScanLog.id)).where(ScanLog.created_at >= start_of_day)) or 0
    matches_today = db.scalar(
        select(func.count(ScanLog.id)).where(
            ScanLog.created_at >= start_of_day,
            ScanLog.result_type == ScanResultType.MATCH_FOUND,
        )
    ) or 0
    failed_today = db.scalar(
        select(func.count(ScanLog.id)).where(
            ScanLog.created_at >= start_of_day,
            ScanLog.result_type.in_(
                [ScanResultType.NO_MATCH, ScanResultType.CAPTURE_INVALID, ScanResultType.LIVENESS_FAILED]
            ),
        )
    ) or 0

    recent_scan_rows = db.execute(
        select(ScanLog, Person.full_name, User.email)
        .outerjoin(Person, ScanLog.matched_person_id == Person.id)
        .outerjoin(User, ScanLog.scanned_by == User.id)
        .order_by(ScanLog.created_at.desc())
        .limit(5)
    ).all()
    recent_enrollment_rows = db.execute(
        select(EnrollmentLog, Person.full_name, User.email)
        .outerjoin(Person, EnrollmentLog.person_id == Person.id)
        .outerjoin(User, EnrollmentLog.performed_by == User.id)
        .order_by(EnrollmentLog.created_at.desc())
        .limit(5)
    ).all()
    recent_admin_rows = db.execute(
        select(AuditLog, User.email)
        .outerjoin(User, AuditLog.actor_user_id == User.id)
        .order_by(AuditLog.created_at.desc())
        .limit(5)
    ).all()

    return DashboardSummary(
        total_enrolled_people=total_enrolled_people,
        scan_attempts_today=scan_attempts_today,
        matches_today=matches_today,
        failed_today=failed_today,
        recent_scans=[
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
            for scan, person_name, user_email in recent_scan_rows
        ],
        recent_enrollments=[
            EnrollmentLogResponse(
                id=record.id,
                person_id=record.person_id,
                person_name=person_name,
                action_type=record.action_type,
                performed_by_email=user_email,
                metadata_json=record.metadata_json,
                created_at=record.created_at,
            )
            for record, person_name, user_email in recent_enrollment_rows
        ],
        recent_admin_events=[
            AuditLogResponse(
                id=record.id,
                event_type=record.event_type,
                actor_email=user_email,
                entity_type=record.entity_type,
                entity_id=record.entity_id,
                success=record.success,
                metadata_json=record.metadata_json,
                created_at=record.created_at,
            )
            for record, user_email in recent_admin_rows
        ],
    )
