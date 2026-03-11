from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.orm import Session

from app.api.deps import enforce_csrf_protection, get_current_user
from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import ApiError
from app.schemas.auth import AuthResponse, LoginRequest, UserResponse
from app.services.audit import log_audit
from app.services.auth import (
    authenticate_user,
    clear_session,
    create_session,
    enforce_auth_rate_limit,
    get_session_from_token,
    record_auth_event,
    revoke_session,
)
from app.models.enums import AuditEventType
from app.models.user import User

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)) -> AuthResponse:
    enforce_auth_rate_limit(db, request)
    user = authenticate_user(db, payload.email, payload.password)
    if not user:
        record_auth_event(db, success=False, request=request, user=None, email=payload.email)
        db.commit()
        raise ApiError("Invalid email or password", status_code=status.HTTP_401_UNAUTHORIZED)

    user.last_login_at = datetime.now(timezone.utc)
    csrf_token = create_session(db, user, request, response)
    record_auth_event(db, success=True, request=request, user=user, email=user.email)
    db.add(user)
    db.commit()
    return AuthResponse(user=UserResponse.model_validate(user), csrf_token=csrf_token)


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    _: None = Depends(enforce_csrf_protection),
) -> dict[str, str]:
    session = get_session_from_token(db, request.cookies.get(settings.session_cookie_name))
    revoke_session(db, session)
    log_audit(
        db,
        event_type=AuditEventType.AUTH_LOGOUT,
        entity_type="auth",
        entity_id=str(current_user.id),
        success=True,
        actor=current_user,
        request=request,
    )
    db.commit()
    clear_session(response)
    return {"message": "Logged out"}


@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse.model_validate(current_user)
