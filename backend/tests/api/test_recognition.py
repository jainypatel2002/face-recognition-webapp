from __future__ import annotations

import numpy as np

from app.services.face_engine import DetectedFace, MatchCandidate, QualityAssessment
from app.services.image_processing import ProcessedImage
from app.services.liveness import LivenessAssessment


async def _fake_read_upload(self, file):
    return ProcessedImage(
        image=np.zeros((240, 240, 3), dtype=np.uint8),
        normalized_bytes=b"jpeg",
        mime_type="image/jpeg",
        width=240,
        height=240,
        brightness=90.0,
        blur_score=120.0,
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
        blur_score=120.0,
        brightness=90.0,
        face_size_px=180.0 if valid else None,
        pose_score=0.9 if valid else None,
        detected_face=detected_face,
    )


def test_scan_success_returns_match(client, auth_headers, monkeypatch):
    from app.api.routes import recognition as recognition_route

    monkeypatch.setattr(recognition_route.ImageProcessor, "read_upload", _fake_read_upload)
    monkeypatch.setattr(recognition_route.face_engine, "validate_single_face", lambda *args, **kwargs: _quality(True))
    monkeypatch.setattr(
        recognition_route.liveness_service,
        "evaluate",
        lambda **kwargs: LivenessAssessment(score=0.9, reasons=[], metrics={}),
    )
    monkeypatch.setattr(
        recognition_route.face_engine,
        "compare_embedding_to_gallery",
        lambda *args, **kwargs: [
            MatchCandidate(
                person_id="33333333-3333-3333-3333-333333333333",
                full_name="Taylor Morgan",
                nickname=None,
                thumbnail_path=None,
                score=0.83,
                top_scores=[0.83, 0.8],
            )
        ],
    )
    monkeypatch.setattr(recognition_route, "_load_gallery", lambda db: [])

    response = client.post(
        "/api/recognition/scan",
        files=[("image", ("scan.jpg", b"jpeg", "image/jpeg"))],
        data={"capture_mode": "live_camera"},
        headers=auth_headers,
    )

    assert response.status_code == 200
    assert response.json()["result_type"] == "match_found"


def test_scan_invalid_capture_is_logged(client, auth_headers, monkeypatch):
    from app.api.routes import recognition as recognition_route

    monkeypatch.setattr(recognition_route.ImageProcessor, "read_upload", _fake_read_upload)
    monkeypatch.setattr(recognition_route.face_engine, "validate_single_face", lambda *args, **kwargs: _quality(False))

    response = client.post(
        "/api/recognition/scan",
        files=[("image", ("scan.jpg", b"jpeg", "image/jpeg"))],
        data={"capture_mode": "live_camera"},
        headers=auth_headers,
    )

    assert response.status_code == 200
    assert response.json()["result_type"] == "capture_invalid"

