from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr

from app.models.enums import UserRole
from app.schemas.common import ApiSchema


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserResponse(ApiSchema):
    id: UUID
    email: EmailStr
    role: UserRole
    created_at: datetime
    updated_at: datetime
    last_login_at: datetime | None


class AuthResponse(ApiSchema):
    user: UserResponse
    csrf_token: str

