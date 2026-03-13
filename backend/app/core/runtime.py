from __future__ import annotations

from typing import Any, Literal, TypedDict

from fastapi import FastAPI


class RecognitionStartupState(TypedDict):
    status: Literal["starting", "ok", "degraded"]
    ready: bool
    error_category: str | None
    error_message: str | None
    details: dict[str, Any] | None


def set_recognition_startup_state(
    app: FastAPI,
    *,
    status: Literal["starting", "ok", "degraded"],
    ready: bool,
    error_category: str | None = None,
    error_message: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    app.state.recognition_startup = RecognitionStartupState(
        status=status,
        ready=ready,
        error_category=error_category,
        error_message=error_message,
        details=details,
    )


def get_recognition_startup_state(app: FastAPI) -> RecognitionStartupState:
    state = getattr(app.state, "recognition_startup", None)
    if state is None:
        return RecognitionStartupState(
            status="starting",
            ready=False,
            error_category=None,
            error_message=None,
            details=None,
        )
    return RecognitionStartupState(
        status=state.get("status", "starting"),
        ready=bool(state.get("ready", False)),
        error_category=state.get("error_category"),
        error_message=state.get("error_message"),
        details=state.get("details"),
    )
