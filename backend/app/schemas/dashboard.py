from __future__ import annotations

from pydantic import BaseModel

from app.schemas.logs import AuditLogResponse, EnrollmentLogResponse, ScanLogResponse


class DashboardSummary(BaseModel):
    total_enrolled_people: int
    scan_attempts_today: int
    matches_today: int
    failed_today: int
    recent_scans: list[ScanLogResponse]
    recent_enrollments: list[EnrollmentLogResponse]
    recent_admin_events: list[AuditLogResponse]

