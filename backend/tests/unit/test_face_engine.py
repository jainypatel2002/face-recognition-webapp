from __future__ import annotations

import numpy as np

from app.services.face_engine import DetectedFace, FaceEngine, GalleryEntry


def test_compare_embedding_to_gallery_prefers_stronger_person():
    engine = FaceEngine()
    probe = np.array([1.0, 0.0, 0.0], dtype=np.float32)
    gallery = [
        GalleryEntry(
            person_id="11111111-1111-1111-1111-111111111111",
            full_name="Close Match",
            nickname=None,
            thumbnail_path=None,
            embeddings=[
                np.array([0.98, 0.02, 0.0], dtype=np.float32),
                np.array([0.96, 0.04, 0.0], dtype=np.float32),
            ],
        ),
        GalleryEntry(
            person_id="22222222-2222-2222-2222-222222222222",
            full_name="Weaker Match",
            nickname=None,
            thumbnail_path=None,
            embeddings=[np.array([0.75, 0.25, 0.0], dtype=np.float32)],
        ),
    ]

    candidates = engine.compare_embedding_to_gallery(probe, gallery)

    assert candidates[0].full_name == "Close Match"
    assert candidates[0].score > candidates[1].score


def test_validate_single_face_rejects_multiple_faces(monkeypatch):
    engine = FaceEngine()
    dummy_face = DetectedFace(
        bbox=np.array([0, 0, 100, 100], dtype=np.float32),
        landmarks=np.zeros((5, 2), dtype=np.float32),
        embedding=np.ones(3, dtype=np.float32),
    )
    monkeypatch.setattr(engine, "detect_faces", lambda image: [dummy_face, dummy_face])

    result = engine.validate_single_face(
        np.zeros((200, 200, 3), dtype=np.uint8),
        blur_score=120.0,
        brightness=90.0,
        min_face_size=80,
    )

    assert result.valid is False
    assert result.reasons == ["multiple_faces_found"]

