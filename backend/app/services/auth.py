from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import ApiError
from app.core.security import (
    generate_csrf_token,
    generate_session_token,
    hash_token,
    verify_password,
)
from app.models.auth_session import AuthSession
from app.models.user import User
from app.services.audit import log_audit
from app.models.enums import AuditEventType

settings = get_settings()


def authenticate_user(db: Session, email: str, password: str) -> User | None:
    user = db.scalar(select(User).where(User.email == email.lower().strip()))
    if not user:
        return None
    if not verify_password(password, user.password_hash):
        return None
    return user


def create_session(db: Session, user: User, request: Request, response: Response) -> str:
    token = generate_session_token()
    csrf_token = generate_csrf_token()
    expires_at = datetime.now(timezone.utc) + timedelta(hours=settings.session_ttl_hours)

    session = AuthSession(
        user_id=user.id,
        token_hash=hash_token(token),
        csrf_token=csrf_token,
        expires_at=expires_at,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )
    db.add(session)

    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        httponly=True,
        secure=settings.secure_cookies,
        samesite="lax",
        max_age=settings.session_ttl_hours * 3600,
        path="/",
    )
    response.set_cookie(
        key=settings.csrf_cookie_name,
        value=csrf_token,
        httponly=False,
        secure=settings.secure_cookies,
        samesite="lax",
        max_age=settings.session_ttl_hours * 3600,
        path="/",
    )
    return csrf_token


def clear_session(response: Response) -> None:
    response.delete_cookie(settings.session_cookie_name, path="/")
    response.delete_cookie(settings.csrf_cookie_name, path="/")


def revoke_session(db: Session, session: AuthSession | None) -> None:
    if not session:
        return
    session.revoked_at = datetime.now(timezone.utc)
    db.add(session)


def get_session_from_token(db: Session, token: str | None) -> AuthSession | None:
    if not token:
        return None
    session = db.scalar(select(AuthSession).where(AuthSession.token_hash == hash_token(token)))
    if not session:
        return None
    if session.revoked_at or session.expires_at < datetime.now(timezone.utc):
        return None
    return session


def require_csrf(request: Request) -> None:
    cookie_value = request.cookies.get(settings.csrf_cookie_name)
    header_value = request.headers.get("x-csrf-token")
    if not cookie_value or not header_value or cookie_value != header_value:
        raise ApiError("CSRF validation failed", status_code=403)


def enforce_auth_rate_limit(db: Session, request: Request) -> None:
    from datetime import timedelta

    from sqlalchemy import func

    from app.models.audit_log import AuditLog

    since = datetime.now(timezone.utc) - timedelta(minutes=1)
    ip_address = request.client.host if request.client else "unknown"
    recent = db.scalar(
        select(func.count(AuditLog.id)).where(
            AuditLog.entity_type == "auth",
            AuditLog.ip_address == ip_address,
            AuditLog.created_at >= since,
        )
    )
    if recent and recent >= settings.rate_limit_auth_per_minute:
        raise ApiError("Too many authentication attempts. Please try again later.", status_code=429)


def record_auth_event(
    db: Session,
    *,
    success: bool,
    request: Request,
    user: User | None,
    email: str,
) -> None:
    log_audit(
        db,
        event_type=AuditEventType.AUTH_LOGIN_SUCCESS if success else AuditEventType.AUTH_LOGIN_FAILED,
        entity_type="auth",
        entity_id=str(user.id) if user else email,
        success=success,
        actor=user,
        request=request,
        metadata_json={"email": email},
    )

