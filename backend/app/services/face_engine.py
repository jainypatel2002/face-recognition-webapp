from __future__ import annotations

from dataclasses import dataclass
import os
from typing import Iterable
from uuid import UUID

import numpy as np

from app.core.config import get_settings

settings = get_settings()


class FaceEngineWarmupError(RuntimeError):
    def __init__(self, message: str, *, category: str, details: dict[str, object] | None = None) -> None:
        super().__init__(message)
        self.category = category
        self.details = details or {}


@dataclass
class DetectedFace:
    bbox: np.ndarray
    landmarks: np.ndarray
    embedding: np.ndarray

    @property
    def face_size(self) -> float:
        x1, y1, x2, y2 = self.bbox.astype(float)
        return min(x2 - x1, y2 - y1)


@dataclass
class QualityAssessment:
    valid: bool
    score: float
    reasons: list[str]
    blur_score: float
    brightness: float
    face_size_px: float | None
    pose_score: float | None
    detected_face: DetectedFace | None


@dataclass
class GalleryEntry:
    person_id: UUID
    full_name: str
    nickname: str | None
    thumbnail_path: str | None
    embeddings: list[np.ndarray]


@dataclass
class MatchCandidate:
    person_id: UUID
    full_name: str
    nickname: str | None
    thumbnail_path: str | None
    score: float
    top_scores: list[float]


class FaceEngine:
    def __init__(self) -> None:
        self._app = None

    def warmup(self) -> None:
        try:
            self._get_app()
        except Exception as exc:
            raise self._build_warmup_error(exc) from exc

    def _get_app(self):
        if self._app is None:
            os.environ.setdefault("MPLCONFIGDIR", str(settings.matplotlib_config_dir))
            from insightface.app import FaceAnalysis

            self._app = FaceAnalysis(
                name=settings.face_model_name,
                root=str(settings.face_model_dir),
                providers=settings.onnx_providers,
                allowed_modules=["detection", "recognition"],
            )
            self._app.prepare(ctx_id=0, det_size=(settings.face_model_det_size, settings.face_model_det_size))
        return self._app

    def _build_warmup_error(self, error: Exception) -> FaceEngineWarmupError:
        message = str(error)
        details = {
            "cause": message,
            "model_name": settings.face_model_name,
            "model_cache_dir": str(settings.face_model_dir),
        }
        lower_message = message.lower()
        if any(
            token in lower_message
            for token in (
                "httpsconnectionpool",
                "failed to resolve",
                "max retries exceeded",
                "connectionerror",
                "nodename nor servname provided",
            )
        ):
            return FaceEngineWarmupError(
                (
                    f"Recognition model '{settings.face_model_name}' is not cached locally and "
                    "could not be downloaded. Connect to the internet once so InsightFace can "
                    f"populate {settings.face_model_dir}, then restart the backend."
                ),
                category="MODEL_DOWNLOAD_FAILED",
                details=details,
            )
        return FaceEngineWarmupError(
            (
                f"Recognition model '{settings.face_model_name}' could not be initialized. "
                "Check the backend logs and /health for startup diagnostics."
            ),
            category="MODEL_INIT_FAILED",
            details=details,
        )

    def detect_faces(self, image: np.ndarray) -> list[DetectedFace]:
        app = self._get_app()
        faces = app.get(image)
        detected: list[DetectedFace] = []
        for face in faces:
            detected.append(
                DetectedFace(
                    bbox=np.asarray(face.bbox, dtype=np.float32),
                    landmarks=np.asarray(face.kps, dtype=np.float32),
                    embedding=np.asarray(face.normed_embedding, dtype=np.float32),
                )
            )
        return detected

    def detect_face(self, image: np.ndarray) -> list[DetectedFace]:
        return self.detect_faces(image)

    def validate_single_face(self, image: np.ndarray, *, blur_score: float, brightness: float, min_face_size: int) -> QualityAssessment:
        faces = self.detect_faces(image)
        reasons: list[str] = []

        if not faces:
            return QualityAssessment(
                valid=False,
                score=0.0,
                reasons=["no_face_found"],
                blur_score=blur_score,
                brightness=brightness,
                face_size_px=None,
                pose_score=None,
                detected_face=None,
            )
        if len(faces) > 1:
            return QualityAssessment(
                valid=False,
                score=0.0,
                reasons=["multiple_faces_found"],
                blur_score=blur_score,
                brightness=brightness,
                face_size_px=None,
                pose_score=None,
                detected_face=None,
            )

        face = faces[0]
        face_size = face.face_size
        pose_score = self._pose_score(face.landmarks)

        if blur_score < 90:
            reasons.append("too_blurry")
        if brightness < 55:
            reasons.append("too_dark")
        if face_size < min_face_size:
            reasons.append("face_too_small")
        if pose_score < 0.55:
            reasons.append("extreme_angle")

        size_score = float(np.clip(face_size / max(min_face_size * 1.5, 1), 0.0, 1.0))
        blur_norm = float(np.clip(blur_score / 180.0, 0.0, 1.0))
        brightness_norm = float(np.clip(brightness / 120.0, 0.0, 1.0))
        score = float(np.mean([size_score, blur_norm, brightness_norm, pose_score]))

        return QualityAssessment(
            valid=not reasons,
            score=score,
            reasons=reasons,
            blur_score=blur_score,
            brightness=brightness,
            face_size_px=float(face_size),
            pose_score=pose_score,
            detected_face=face,
        )

    def _pose_score(self, landmarks: np.ndarray) -> float:
        left_eye, right_eye, nose, left_mouth, right_mouth = landmarks
        eye_distance = np.linalg.norm(right_eye - left_eye) + 1e-6
        eye_center = (left_eye + right_eye) / 2.0
        mouth_center = (left_mouth + right_mouth) / 2.0
        yaw = abs((nose[0] - eye_center[0]) / eye_distance)
        roll = abs((right_eye[1] - left_eye[1]) / eye_distance)
        pitch = abs(((mouth_center[1] - nose[1]) / max(nose[1] - eye_center[1], 1e-6)) - 1.05)
        penalty = yaw * 0.9 + roll * 1.1 + pitch * 0.8
        return float(np.clip(1.0 - penalty, 0.0, 1.0))

    def extract_embedding(self, image: np.ndarray, *, blur_score: float, brightness: float, min_face_size: int) -> tuple[np.ndarray, QualityAssessment]:
        assessment = self.validate_single_face(
            image,
            blur_score=blur_score,
            brightness=brightness,
            min_face_size=min_face_size,
        )
        if not assessment.valid or assessment.detected_face is None:
            raise ValueError(",".join(assessment.reasons))
        return assessment.detected_face.embedding, assessment

    def compare_embedding_to_gallery(self, embedding: np.ndarray, gallery: Iterable[GalleryEntry]) -> list[MatchCandidate]:
        results: list[MatchCandidate] = []
        for entry in gallery:
            scores = [self._cosine_similarity(embedding, candidate) for candidate in entry.embeddings]
            if not scores:
                continue
            ranked = sorted(scores, reverse=True)
            top_k = ranked[: min(3, len(ranked))]
            aggregate = (0.7 * top_k[0]) + (0.3 * float(np.mean(top_k)))
            results.append(
                MatchCandidate(
                    person_id=entry.person_id,
                    full_name=entry.full_name,
                    nickname=entry.nickname,
                    thumbnail_path=entry.thumbnail_path,
                    score=float(aggregate),
                    top_scores=top_k,
                )
            )
        return sorted(results, key=lambda item: item.score, reverse=True)

    def enroll_face(self, person_id: UUID, image: np.ndarray, *, blur_score: float, brightness: float, min_face_size: int) -> tuple[np.ndarray, QualityAssessment]:
        del person_id
        return self.extract_embedding(
            image,
            blur_score=blur_score,
            brightness=brightness,
            min_face_size=min_face_size,
        )

    def recognize_face(self, image: np.ndarray, *, blur_score: float, brightness: float, min_face_size: int, gallery: Iterable[GalleryEntry]) -> tuple[QualityAssessment, list[MatchCandidate]]:
        embedding, quality = self.extract_embedding(
            image,
            blur_score=blur_score,
            brightness=brightness,
            min_face_size=min_face_size,
        )
        candidates = self.compare_embedding_to_gallery(embedding, gallery)
        return quality, candidates

    @staticmethod
    def _cosine_similarity(left: np.ndarray, right: np.ndarray) -> float:
        denominator = float(np.linalg.norm(left) * np.linalg.norm(right)) + 1e-6
        return float(np.dot(left, right) / denominator)


face_engine = FaceEngine()
