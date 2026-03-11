from __future__ import annotations

import os

os.environ.setdefault("DATABASE_URL", "sqlite:///./test.db")
os.environ.setdefault("SECRET_KEY", "test-secret-key")
os.environ.setdefault("ENVIRONMENT", "test")

import pytest
from fastapi.testclient import TestClient

import app.main as app_main
from app.core.database import SessionLocal, engine
from app.core.security import hash_password
from app.models import Base
from app.models.enums import UserRole
from app.models.user import User
from app.services.settings import get_or_create_settings

app_main.face_engine.warmup = lambda: None


@pytest.fixture(autouse=True)
def reset_database():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
      get_or_create_settings(db)
      db.commit()
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def client():
    with TestClient(app_main.app) as test_client:
        yield test_client


@pytest.fixture
def admin_user():
    with SessionLocal() as db:
        user = User(
            email="admin@example.com",
            password_hash=hash_password("password123"),
            role=UserRole.ADMIN,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        yield user


@pytest.fixture
def auth_headers(client, admin_user):
    response = client.post(
        "/api/auth/login",
        json={"email": admin_user.email, "password": "password123"},
    )
    assert response.status_code == 200
    return {"x-csrf-token": client.cookies.get("fr_csrf")}

