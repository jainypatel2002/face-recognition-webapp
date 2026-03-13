from __future__ import annotations

import pytest

from app.core.config import Settings, SettingsConfigurationError, get_settings


def _build_settings(monkeypatch: pytest.MonkeyPatch, **env: str) -> Settings:
    for key in (
        "ENVIRONMENT",
        "INTERNAL_API_SECRET",
        "FRONTEND_ORIGIN",
        "FRONTEND_ORIGINS",
        "ONNX_PROVIDERS",
    ):
        monkeypatch.delenv(key, raising=False)

    for key, value in env.items():
        monkeypatch.setenv(key, value)

    return Settings(_env_file=None)


def test_frontend_origins_accepts_comma_separated_values(monkeypatch: pytest.MonkeyPatch) -> None:
    settings = _build_settings(
        monkeypatch,
        ENVIRONMENT="test",
        FRONTEND_ORIGINS=" http://localhost:3000 , http://127.0.0.1:3000 ",
    )

    assert settings.frontend_origins == [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]


def test_frontend_origins_accepts_json_array_and_normalizes_slashes(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = _build_settings(
        monkeypatch,
        ENVIRONMENT="test",
        FRONTEND_ORIGINS='["http://localhost:3000/","http://127.0.0.1:3000"]',
    )

    assert settings.frontend_origins == [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]


def test_onnx_providers_accepts_comma_separated_values(monkeypatch: pytest.MonkeyPatch) -> None:
    settings = _build_settings(
        monkeypatch,
        ENVIRONMENT="test",
        ONNX_PROVIDERS="CPUExecutionProvider, CUDAExecutionProvider",
    )

    assert settings.onnx_providers == [
        "CPUExecutionProvider",
        "CUDAExecutionProvider",
    ]


def test_get_settings_raises_clear_frontend_origins_error(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("ENVIRONMENT", "development")
    monkeypatch.setenv("INTERNAL_API_SECRET", "test-internal-secret")
    monkeypatch.setenv("FRONTEND_ORIGINS", "http://localhost:3000/app")
    monkeypatch.setenv("ONNX_PROVIDERS", "CPUExecutionProvider")

    try:
        with pytest.raises(
            SettingsConfigurationError,
            match="Invalid FRONTEND_ORIGINS in backend/.env",
        ):
            get_settings()
    finally:
        get_settings.cache_clear()
