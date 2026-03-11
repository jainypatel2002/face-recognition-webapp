from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api.deps import enforce_csrf_protection, require_roles
from app.core.database import get_db
from app.models.enums import AuditEventType, UserRole
from app.models.user import User
from app.schemas.settings import SettingsResponse, SettingsUpdateRequest
from app.services.audit import log_audit
from app.services.settings import get_or_create_settings

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=SettingsResponse)
def get_settings_route(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> SettingsResponse:
    record = get_or_create_settings(db)
    return SettingsResponse.model_validate(record)


@router.patch("", response_model=SettingsResponse, dependencies=[Depends(enforce_csrf_protection)])
def update_settings(
    payload: SettingsUpdateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
) -> SettingsResponse:
    record = get_or_create_settings(db)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(record, field, value)
    record.updated_by = current_user.id
    db.add(record)
    log_audit(
        db,
        event_type=AuditEventType.SETTINGS_UPDATED,
        entity_type="settings",
        entity_id="1",
        success=True,
        actor=current_user,
        request=request,
        metadata_json=updates,
    )
    db.commit()
    db.refresh(record)
    return SettingsResponse.model_validate(record)
