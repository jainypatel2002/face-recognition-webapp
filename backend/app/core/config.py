from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )

    app_name: str = "Private Face Recognition"
    environment: Literal["development", "test", "production"] = "development"
    debug: bool = False
    api_prefix: str = "/api"

    database_url: str = Field(
        default="postgresql+psycopg://facerecognition:facerecognition@localhost:5432/facerecognition",
        alias="DATABASE_URL",
    )
    frontend_origin: str = "http://localhost:3000"

    secret_key: str = Field(alias="SECRET_KEY")
    embedding_encryption_key: str = ""
    password_pepper: str = ""

    session_cookie_name: str = "fr_session"
    csrf_cookie_name: str = "fr_csrf"
    session_ttl_hours: int = 12

    storage_dir: Path = Path("storage/private")
    face_model_name: str = "buffalo_l"
    face_model_dir: Path = Path("model-cache")
    face_model_auto_download: bool = True
    face_model_det_size: int = 640
    onnx_providers: list[str] = ["CPUExecutionProvider"]

    default_match_threshold: float = 0.42
    default_duplicate_threshold: float = 0.52
    default_liveness_threshold: float = 0.58
    default_min_face_size: int = 160
    default_max_image_size_mb: int = 8
    request_size_limit_mb: int = 12
    rate_limit_scan_per_minute: int = 12
    rate_limit_auth_per_minute: int = 15

    @field_validator("onnx_providers", mode="before")
    @classmethod
    def parse_providers(cls, value: object) -> list[str]:
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        if isinstance(value, list):
            return [str(item) for item in value]
        return ["CPUExecutionProvider"]

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def secure_cookies(self) -> bool:
        return self.is_production


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.storage_dir.mkdir(parents=True, exist_ok=True)
    settings.face_model_dir.mkdir(parents=True, exist_ok=True)
    return settings

