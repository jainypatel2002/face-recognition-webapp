from __future__ import annotations

import os

os.environ.setdefault("INTERNAL_API_SECRET", "test-internal-secret")
os.environ.setdefault("ENVIRONMENT", "test")

import pytest
from fastapi.testclient import TestClient

import app.main as app_main

app_main.face_engine.warmup = lambda: None


@pytest.fixture
def client():
    with TestClient(app_main.app) as test_client:
        yield test_client


@pytest.fixture
def internal_headers():
    return {"x-internal-api-secret": "test-internal-secret"}
