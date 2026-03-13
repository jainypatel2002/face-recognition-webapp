from fastapi import APIRouter, Request

from app.core.config import get_settings
from app.core.runtime import get_recognition_startup_state

router = APIRouter(tags=["health"])


@router.get("/health")
def health(request: Request) -> dict[str, object]:
    settings = get_settings()
    startup = get_recognition_startup_state(request.app)
    base_url = str(request.base_url).rstrip("/")
    return {
        "status": startup["status"],
        "recognition_ready": startup["ready"],
        "environment": settings.environment,
        "service": settings.app_name,
        "health_url": f"{base_url}/health",
        "docs_url": f"{base_url}/docs",
        "startup_error_category": startup["error_category"],
        "startup_error_message": startup["error_message"],
        "model_cache_dir": str(settings.face_model_dir),
    }
