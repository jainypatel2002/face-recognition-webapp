from fastapi import Header, Request

from app.core.config import get_settings
from app.core.exceptions import ApiError
from app.core.runtime import get_recognition_startup_state

def require_internal_secret(
    request: Request,
    x_internal_api_secret: str | None = Header(default=None),
) -> None:
    settings = get_settings()
    header_name = settings.internal_api_header_name
    if not x_internal_api_secret:
        raise ApiError(
            f"Missing {header_name} header. Set INTERNAL_API_SECRET in frontend/.env.local and backend/.env to the same value.",
            status_code=401,
            details={
                "reason": "SECRET_MISSING",
                "header": header_name,
            },
        )
    if x_internal_api_secret != settings.internal_api_secret:
        raise ApiError(
            "Unauthorized internal caller. INTERNAL_API_SECRET does not match the backend configuration.",
            status_code=401,
            details={
                "reason": "SECRET_MISMATCH",
                "header": header_name,
            },
        )


def require_recognition_ready(request: Request) -> None:
    startup = get_recognition_startup_state(request.app)
    if startup["ready"]:
        return

    raise ApiError(
        startup["error_message"]
        or "Recognition engine is still starting. Check /health and retry once the backend is ready.",
        status_code=503,
        details={
            "reason": startup["error_category"] or "RECOGNITION_ENGINE_NOT_READY",
            "startup_status": startup["status"],
            "startup_details": startup["details"],
        },
    )
