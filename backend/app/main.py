from __future__ import annotations

from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import health, recognition
from app.core.config import get_settings
from app.core.exceptions import (
    ApiError,
    api_error_handler,
    unhandled_exception_handler,
    validation_error_handler,
)
from app.core.logging import configure_logging
from app.core.middleware import RequestIdMiddleware, RequestSizeLimitMiddleware, SecurityHeadersMiddleware
from app.core.runtime import set_recognition_startup_state
from app.services.face_engine import face_engine

settings_obj = get_settings()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    configure_logging()
    set_recognition_startup_state(app, status="starting", ready=False)
    try:
        face_engine.warmup()
    except Exception as exc:
        logger.exception("Recognition engine warmup failed")
        set_recognition_startup_state(
            app,
            status="degraded",
            ready=False,
            error_category=getattr(exc, "category", "MODEL_INIT_FAILED"),
            error_message=str(exc),
            details=getattr(exc, "details", {"cause": str(exc)}),
        )
    else:
        set_recognition_startup_state(app, status="ok", ready=True)
    yield


app = FastAPI(
    title=settings_obj.app_name,
    debug=settings_obj.debug,
    docs_url="/docs",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings_obj.frontend_origins,
    allow_credentials=False,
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
app.include_router(recognition.router)
