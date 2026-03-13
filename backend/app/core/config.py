from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import AnyHttpUrl, Field, TypeAdapter, ValidationError, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict, SettingsError

BACKEND_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ENV_FILE = BACKEND_ROOT / ".env"
BACKEND_ENV_LABEL = "backend/.env"
DEFAULT_LOCAL_FRONTEND_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
DEFAULT_ONNX_PROVIDERS = ["CPUExecutionProvider"]
StringListSetting = Annotated[list[str], NoDecode]
HTTP_ORIGIN_ADAPTER = TypeAdapter(AnyHttpUrl)
FRONTEND_ORIGINS_FORMAT_HINT = (
    'Use either a JSON array like ["http://localhost:3000","http://127.0.0.1:3000"] '
    "or a comma-separated list like http://localhost:3000,http://127.0.0.1:3000."
)
ONNX_PROVIDERS_FORMAT_HINT = (
    'Use either a JSON array like ["CPUExecutionProvider"] '
    "or a comma-separated list like CPUExecutionProvider,CUDAExecutionProvider."
)


class SettingsConfigurationError(RuntimeError):
    """Raised when backend settings are invalid or misleading for local setup."""


def _parse_list_setting(
    value: object,
    *,
    env_name: str,
    default: list[str],
    format_hint: str,
) -> list[str]:
    if value is None:
        return default.copy()

    items: list[object]
    if isinstance(value, str):
        raw_value = value.strip()
        if not raw_value:
            return default.copy()
        if raw_value.startswith("["):
            try:
                parsed_value = json.loads(raw_value)
            except json.JSONDecodeError as exc:
                raise ValueError(f"Invalid {env_name} in {BACKEND_ENV_LABEL}. {format_hint}") from exc
            if not isinstance(parsed_value, list):
                raise ValueError(
                    f"Invalid {env_name} in {BACKEND_ENV_LABEL}. JSON input must be an array. {format_hint}"
                )
            items = parsed_value
        else:
            items = raw_value.split(",")
    elif isinstance(value, list):
        items = value
    else:
        raise ValueError(f"Invalid {env_name} in {BACKEND_ENV_LABEL}. {format_hint}")

    cleaned_items: list[str] = []
    for item in items:
        if not isinstance(item, str):
            raise ValueError(
                f"Invalid {env_name} in {BACKEND_ENV_LABEL}. Every list entry must be a string. {format_hint}"
            )
        stripped_item = item.strip()
        if stripped_item:
            cleaned_items.append(stripped_item)

    if not cleaned_items:
        return default.copy()
    return cleaned_items


def _normalize_http_origin(origin: str, *, env_name: str) -> str:
    format_hint = FRONTEND_ORIGINS_FORMAT_HINT
    try:
        normalized = str(HTTP_ORIGIN_ADAPTER.validate_python(origin))
    except ValidationError as exc:
        raise ValueError(
            f"Invalid {env_name} in {BACKEND_ENV_LABEL}. {format_hint} Invalid entry: {origin!r}."
        ) from exc

    parts = urlsplit(normalized)
    try:
        port = parts.port
    except ValueError as exc:
        raise ValueError(
            f"Invalid {env_name} in {BACKEND_ENV_LABEL}. {format_hint} Invalid entry: {origin!r}."
        ) from exc

    if parts.path not in ("", "/") or parts.query or parts.fragment or parts.username or parts.password:
        raise ValueError(
            f"Invalid {env_name} in {BACKEND_ENV_LABEL}. {format_hint} Each entry must be a bare "
            f"http(s) origin without a path, query string, fragment, or credentials. Invalid entry: {origin!r}."
        )

    host = parts.hostname or ""
    if ":" in host and not host.startswith("["):
        host = f"[{host}]"
    netloc = host if port is None else f"{host}:{port}"
    return f"{parts.scheme}://{netloc}"


def _dedupe_preserving_order(values: list[str]) -> list[str]:
    deduped: list[str] = []
    seen: set[str] = set()
    for value in values:
        if value in seen:
            continue
        seen.add(value)
        deduped.append(value)
    return deduped


def _format_settings_error(error: ValidationError | SettingsError) -> str:
    if isinstance(error, ValidationError):
        messages: list[str] = []
        for detail in error.errors():
            message = detail.get("msg", "Invalid backend configuration.")
            if message.startswith("Value error, "):
                message = message.removeprefix("Value error, ")
            if message not in messages:
                messages.append(message)
        if messages:
            return " ".join(messages)
        return f"Invalid backend configuration in {BACKEND_ENV_LABEL}."

    raw_message = str(error)
    lowered = raw_message.lower()
    if "frontend_origins" in lowered:
        return f"Invalid FRONTEND_ORIGINS in {BACKEND_ENV_LABEL}. {FRONTEND_ORIGINS_FORMAT_HINT}"
    if "onnx_providers" in lowered:
        return f"Invalid ONNX_PROVIDERS in {BACKEND_ENV_LABEL}. {ONNX_PROVIDERS_FORMAT_HINT}"
    return f"Invalid backend configuration in {BACKEND_ENV_LABEL}. {raw_message}"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_ENV_FILE,
        env_file_encoding="utf-8",
        case_sensitive=False,
    )

    app_name: str = "Private Face Recognition Recognition Service"
    environment: Literal["development", "test", "production"] = "development"
    debug: bool = False
    frontend_origin: str | None = Field(default=None, alias="FRONTEND_ORIGIN")
    frontend_origins: StringListSetting = Field(
        default_factory=lambda: DEFAULT_LOCAL_FRONTEND_ORIGINS.copy(),
        alias="FRONTEND_ORIGINS",
    )
    internal_api_header_name: str = "x-internal-api-secret"
    internal_api_secret: str | None = Field(default=None, alias="INTERNAL_API_SECRET")
    recognition_host: str = Field(default="127.0.0.1", alias="RECOGNITION_HOST")
    recognition_port: int = Field(default=8000, alias="RECOGNITION_PORT")

    request_size_limit_mb: int = 12
    face_model_name: str = "buffalo_l"
    face_model_dir: Path = Field(default=BACKEND_ROOT / "model-cache", alias="FACE_MODEL_DIR")
    storage_dir: Path = Field(default=BACKEND_ROOT / "storage", alias="STORAGE_DIR")
    matplotlib_config_dir: Path = Field(
        default=BACKEND_ROOT / ".cache" / "matplotlib",
        alias="MPLCONFIGDIR",
    )
    face_model_det_size: int = 640
    onnx_providers: StringListSetting = Field(
        default_factory=lambda: DEFAULT_ONNX_PROVIDERS.copy(),
        alias="ONNX_PROVIDERS",
    )

    @field_validator("frontend_origin", mode="before")
    @classmethod
    def parse_frontend_origin(cls, value: object) -> str | None:
        if value is None:
            return None
        if isinstance(value, str):
            stripped_value = value.strip()
            if not stripped_value:
                return None
            return _normalize_http_origin(stripped_value, env_name="FRONTEND_ORIGIN")
        raise ValueError(
            f"Invalid FRONTEND_ORIGIN in {BACKEND_ENV_LABEL}. Use a single bare http(s) origin "
            'like "http://localhost:3000".'
        )

    @field_validator("frontend_origins", mode="before")
    @classmethod
    def parse_frontend_origins(cls, value: object) -> list[str]:
        origins = _parse_list_setting(
            value,
            env_name="FRONTEND_ORIGINS",
            default=DEFAULT_LOCAL_FRONTEND_ORIGINS,
            format_hint=FRONTEND_ORIGINS_FORMAT_HINT,
        )
        return [_normalize_http_origin(origin, env_name="FRONTEND_ORIGINS") for origin in origins]

    @field_validator("onnx_providers", mode="before")
    @classmethod
    def parse_providers(cls, value: object) -> list[str]:
        return _parse_list_setting(
            value,
            env_name="ONNX_PROVIDERS",
            default=DEFAULT_ONNX_PROVIDERS,
            format_hint=ONNX_PROVIDERS_FORMAT_HINT,
        )

    @field_validator("face_model_dir", "storage_dir", "matplotlib_config_dir", mode="before")
    @classmethod
    def resolve_backend_relative_path(cls, value: object) -> Path:
        if isinstance(value, Path):
            return value if value.is_absolute() else BACKEND_ROOT / value
        if isinstance(value, str):
            path = Path(value)
            return path if path.is_absolute() else BACKEND_ROOT / path
        return Path(value)  # type: ignore[arg-type]

    @model_validator(mode="after")
    def normalize_origins_and_validate_secret(self) -> "Settings":
        merged_origins = self.frontend_origins.copy()
        if self.frontend_origin and self.frontend_origin not in merged_origins:
            merged_origins.append(self.frontend_origin)
        self.frontend_origins = _dedupe_preserving_order(merged_origins)

        if self.environment != "test" and not self.internal_api_secret:
            raise ValueError(
                "INTERNAL_API_SECRET is required. Set the same value in backend/.env and "
                "frontend/.env.local before starting the recognition service."
            )
        return self


def load_settings() -> Settings:
    try:
        return Settings()
    except (ValidationError, SettingsError) as error:
        raise SettingsConfigurationError(_format_settings_error(error)) from error


@lru_cache
def get_settings() -> Settings:
    settings = load_settings()
    settings.face_model_dir.mkdir(parents=True, exist_ok=True)
    settings.storage_dir.mkdir(parents=True, exist_ok=True)
    settings.matplotlib_config_dir.mkdir(parents=True, exist_ok=True)
    return settings
