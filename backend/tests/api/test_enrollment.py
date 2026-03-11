from __future__ import annotations

import numpy as np

from app.services.face_engine import DetectedFace, MatchCandidate, QualityAssessment
from app.services.image_processing import ProcessedImage


def _quality(embedding: np.ndarray) -> QualityAssessment:
    return QualityAssessment(
        valid=True,
        score=0.93,
        reasons=[],
        blur_score=120.0,
        brightness=90.0,
        face_size_px=180.0,
        pose_score=0.88,
        detected_face=DetectedFace(
            bbox=np.array([0, 0, 180, 180], dtype=np.float32),
            landmarks=np.array(
                [[40, 55], [140, 55], [90, 95], [60, 145], [120, 145]],
                dtype=np.float32,
            ),
            embedding=embedding,
        ),
    )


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


def test_enrollment_upload_success(client, auth_headers, monkeypatch):
    from app.api.routes import enrollment as enrollment_route

    person = client.post(
        "/api/people",
        json={"full_name": "Taylor Morgan", "status": "active"},
        headers=auth_headers,
    ).json()

    embedding = np.ones(512, dtype=np.float32)
    monkeypatch.setattr(enrollment_route.ImageProcessor, "read_upload", _fake_read_upload)
    monkeypatch.setattr(
        enrollment_route.face_engine,
        "enroll_face",
        lambda *args, **kwargs: (embedding, _quality(embedding)),
    )
    monkeypatch.setattr(
        enrollment_route.face_engine,
        "compare_embedding_to_gallery",
        lambda *args, **kwargs: [],
    )

    response = client.post(
        f"/api/people/{person['id']}/enrollments/upload",
        files=[("files", ("face.jpg", b"jpeg", "image/jpeg"))],
        data={"override_duplicate": "false"},
        headers=auth_headers,
    )

    assert response.status_code == 200
    assert response.json()["accepted_count"] == 1
    assert response.json()["items"][0]["accepted"] is True


def test_enrollment_duplicate_warning_requires_override(client, auth_headers, monkeypatch):
    from app.api.routes import enrollment as enrollment_route

    person = client.post(
        "/api/people",
        json={"full_name": "Alex Stone", "status": "active"},
        headers=auth_headers,
    ).json()

    embedding = np.ones(512, dtype=np.float32)
    monkeypatch.setattr(enrollment_route.ImageProcessor, "read_upload", _fake_read_upload)
    monkeypatch.setattr(
        enrollment_route.face_engine,
        "enroll_face",
        lambda *args, **kwargs: (embedding, _quality(embedding)),
    )
    monkeypatch.setattr(
        enrollment_route.face_engine,
        "compare_embedding_to_gallery",
        lambda *args, **kwargs: [
            MatchCandidate(
                person_id="22222222-2222-2222-2222-222222222222",
                full_name="Existing Person",
                nickname=None,
                thumbnail_path=None,
                score=0.75,
                top_scores=[0.75],
            )
        ],
    )

    response = client.post(
        f"/api/people/{person['id']}/enrollments/upload",
        files=[("files", ("face.jpg", b"jpeg", "image/jpeg"))],
        data={"override_duplicate": "false"},
        headers=auth_headers,
    )

    assert response.status_code == 422
    assert response.json()["details"]["items"][0]["reason"] == "duplicate_face_detected"

