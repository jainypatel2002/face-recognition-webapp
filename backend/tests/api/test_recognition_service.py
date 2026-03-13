from __future__ import annotations

import numpy as np

from app.services.face_engine import DetectedFace, QualityAssessment
from app.services.image_processing import ProcessedImage
from app.services.liveness import LivenessAssessment


async def _fake_read_upload(self, file):
    return ProcessedImage(
        image=np.zeros((240, 240, 3), dtype=np.uint8),
        normalized_bytes=b"jpeg",
        mime_type="image/jpeg",
        width=240,
        height=240,
        brightness=92.0,
        blur_score=140.0,
    )


def _quality(valid: bool = True):
    embedding = np.ones(512, dtype=np.float32)
    detected_face = (
        DetectedFace(
            bbox=np.array([0, 0, 180, 180], dtype=np.float32),
            landmarks=np.array(
                [[40, 55], [140, 55], [90, 95], [60, 145], [120, 145]],
                dtype=np.float32,
            ),
            embedding=embedding,
        )
        if valid
        else None
    )
    return QualityAssessment(
        valid=valid,
        score=0.91 if valid else 0.1,
        reasons=[] if valid else ["no_face_found"],
        blur_score=140.0,
        brightness=92.0,
        face_size_px=180.0 if valid else None,
        pose_score=0.9 if valid else None,
        detected_face=detected_face,
    )


def test_recognize_returns_embedding_and_liveness(client, internal_headers, monkeypatch):
    from app.api.routes import recognition as recognition_route

    monkeypatch.setattr(recognition_route.ImageProcessor, "read_upload", _fake_read_upload)
    monkeypatch.setattr(
        recognition_route.face_engine,
        "validate_single_face",
        lambda *args, **kwargs: _quality(True),
    )
    monkeypatch.setattr(
        recognition_route.liveness_service,
        "evaluate",
        lambda **kwargs: LivenessAssessment(score=0.84, reasons=[], metrics={}),
    )

    response = client.post(
        "/recognize",
        files=[("image", ("scan.jpg", b"jpeg", "image/jpeg"))],
        data={"capture_mode": "live_camera"},
        headers=internal_headers,
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["valid"] is True
    assert len(payload["embedding"]) == 512
    assert payload["liveness_score"] == 0.84
    assert payload["normalized_image_base64"]


def test_precheck_returns_invalid_reason(client, internal_headers, monkeypatch):
    from app.api.routes import recognition as recognition_route

    monkeypatch.setattr(recognition_route.ImageProcessor, "read_upload", _fake_read_upload)
    monkeypatch.setattr(
        recognition_route.face_engine,
        "validate_single_face",
        lambda *args, **kwargs: _quality(False),
    )

    response = client.post(
        "/precheck",
        files=[("image", ("scan.jpg", b"jpeg", "image/jpeg"))],
        headers=internal_headers,
    )

    assert response.status_code == 200
    assert response.json()["reason"] == "no_face_found"
    assert response.json()["valid"] is False


def test_enroll_returns_embedding_for_valid_face(client, internal_headers, monkeypatch):
    from app.api.routes import recognition as recognition_route

    monkeypatch.setattr(recognition_route.ImageProcessor, "read_upload", _fake_read_upload)
    monkeypatch.setattr(
        recognition_route.face_engine,
        "validate_single_face",
        lambda *args, **kwargs: _quality(True),
    )

    response = client.post(
        "/enroll",
        files=[("image", ("enroll.jpg", b"jpeg", "image/jpeg"))],
        headers=internal_headers,
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["valid"] is True
    assert len(payload["embedding"]) == 512
