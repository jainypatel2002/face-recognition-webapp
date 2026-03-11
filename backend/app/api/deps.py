from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Callable

from fastapi import Cookie, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import ApiError
from app.models.scan_log import ScanLog
from app.models.user import User
from app.models.enums import UserRole
from app.services.auth import get_session_from_token, require_csrf

settings = get_settings()


def get_current_user(
    session_cookie: str | None = Cookie(default=None, alias=settings.session_cookie_name),
    db: Session = Depends(get_db),
) -> User:
    session = get_session_from_token(db, session_cookie)
    if not session:
        raise ApiError("Authentication required", status_code=401)
    user = db.get(User, session.user_id)
    if not user:
        raise ApiError("Invalid session", status_code=401)
    return user


def get_optional_user(
    session_cookie: str | None = Cookie(default=None, alias=settings.session_cookie_name),
    db: Session = Depends(get_db),
) -> User | None:
    session = get_session_from_token(db, session_cookie)
    if not session:
        return None
    return db.get(User, session.user_id)


def require_roles(*roles: UserRole) -> Callable[[User], User]:
    def dependency(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise ApiError("Insufficient permissions", status_code=403)
        return user

    return dependency


def enforce_csrf_protection(request: Request) -> None:
    require_csrf(request)


def enforce_scan_rate_limit(
    request: Request,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
) -> None:
    since = datetime.now(timezone.utc) - timedelta(minutes=1)
    ip_address = request.client.host if request.client else "unknown"
    filters = [ScanLog.created_at >= since]
    if user:
        filters.append(ScanLog.scanned_by == user.id)
    else:
        filters.append(ScanLog.source_ip == ip_address)
    recent = db.scalar(select(func.count(ScanLog.id)).where(*filters))
    if recent and recent >= settings.rate_limit_scan_per_minute:
        raise ApiError("Too many scan attempts. Please slow down.", status_code=429)

