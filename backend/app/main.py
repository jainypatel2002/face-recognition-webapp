from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import auth, dashboard, enrollment, health, logs, people, recognition, settings
from app.core.config import get_settings
from app.core.exceptions import (
    ApiError,
    api_error_handler,
    unhandled_exception_handler,
    validation_error_handler,
)
from app.core.logging import configure_logging
from app.core.middleware import RequestIdMiddleware, RequestSizeLimitMiddleware, SecurityHeadersMiddleware
from app.core.database import engine
from app.models import Base
from app.services.face_engine import face_engine
from app.services.settings import get_or_create_settings
from sqlalchemy.orm import Session

settings_obj = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    configure_logging()
    if not settings_obj.is_production:
        Base.metadata.create_all(bind=engine)
    with Session(engine) as session:
        get_or_create_settings(session)
        session.commit()
    face_engine.warmup()
    yield


app = FastAPI(
    title=settings_obj.app_name,
    debug=settings_obj.debug,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings_obj.frontend_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(RequestIdMiddleware)
app.add_middleware(RequestSizeLimitMiddleware)
app.add_middleware(SecurityHeadersMiddleware)

app.add_exception_handler(ApiError, api_error_handler)
app.add_exception_handler(RequestValidationError, validation_error_handler)
app.add_exception_handler(Exception, unhandled_exception_handler)

app.include_router(health.router)
app.include_router(auth.router, prefix=settings_obj.api_prefix)
app.include_router(dashboard.router, prefix=settings_obj.api_prefix)
app.include_router(people.router, prefix=settings_obj.api_prefix)
app.include_router(enrollment.router, prefix=settings_obj.api_prefix)
app.include_router(recognition.router, prefix=settings_obj.api_prefix)
app.include_router(logs.router, prefix=settings_obj.api_prefix)
app.include_router(settings.router, prefix=settings_obj.api_prefix)
