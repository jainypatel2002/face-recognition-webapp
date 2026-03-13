from __future__ import annotations


def test_internal_secret_is_required(client):
    response = client.post(
        "/recognize",
        files=[("image", ("scan.jpg", b"jpeg", "image/jpeg"))],
    )

    assert response.status_code == 401
    assert response.json()["details"]["reason"] == "SECRET_MISSING"
    assert "x-internal-api-secret" in response.json()["message"]


def test_internal_secret_mismatch_returns_clear_error(client):
    response = client.post(
        "/recognize",
        files=[("image", ("scan.jpg", b"jpeg", "image/jpeg"))],
        headers={"x-internal-api-secret": "wrong-secret"},
    )

    assert response.status_code == 401
    assert response.json()["details"]["reason"] == "SECRET_MISMATCH"


def test_recognition_endpoint_reports_not_ready_state(client, internal_headers):
    client.app.state.recognition_startup = {
        "status": "degraded",
        "ready": False,
        "error_category": "MODEL_DOWNLOAD_FAILED",
        "error_message": "Recognition model download failed",
        "details": {"model_cache_dir": "backend/model-cache"},
    }

    response = client.post(
        "/recognize",
        files=[("image", ("scan.jpg", b"jpeg", "image/jpeg"))],
        headers=internal_headers,
    )

    assert response.status_code == 503
    assert response.json()["details"]["reason"] == "MODEL_DOWNLOAD_FAILED"
    assert response.json()["message"] == "Recognition model download failed"


def test_health_endpoint_is_available(client):
    response = client.get("/health")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["recognition_ready"] is True
    assert payload["health_url"].endswith("/health")
    assert payload["docs_url"].endswith("/docs")
