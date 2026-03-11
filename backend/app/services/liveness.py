from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np


@dataclass
class LivenessAssessment:
    score: float
    reasons: list[str]
    metrics: dict[str, float]


class HeuristicLivenessService:
    def _moire_penalty(self, image: np.ndarray) -> float:
        gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
        spectrum = np.fft.fftshift(np.fft.fft2(gray))
        magnitude = np.log1p(np.abs(spectrum))
        peak_ratio = float(np.percentile(magnitude, 99.5) / (magnitude.mean() + 1e-6))
        return float(np.clip((peak_ratio - 4.2) / 4.0, 0.0, 1.0))

    def _motion_score(self, reference_landmarks: np.ndarray, burst_landmarks: list[np.ndarray], face_scale: float) -> float:
        if not burst_landmarks:
            return 0.0
        distances = []
        for landmarks in burst_landmarks:
            distances.append(float(np.mean(np.abs(landmarks - reference_landmarks)) / max(face_scale, 1.0)))
        motion = max(distances) if distances else 0.0
        return float(np.clip(motion * 45.0, 0.0, 1.0))

    def evaluate(
        self,
        *,
        primary_image: np.ndarray,
        reference_landmarks: np.ndarray,
        burst_images: list[np.ndarray],
        burst_landmarks: list[np.ndarray],
        face_scale: float,
        capture_mode: str,
        blur_score: float,
    ) -> LivenessAssessment:
        reasons: list[str] = []

        capture_source_score = 1.0 if capture_mode == "live_camera" else 0.0
        if capture_source_score == 0.0:
            reasons.append("capture_not_live")

        moire_penalty = self._moire_penalty(primary_image)
        anti_screen_score = 1.0 - moire_penalty
        if moire_penalty > 0.55:
            reasons.append("screen_pattern_detected")

        motion_score = self._motion_score(reference_landmarks, burst_landmarks, face_scale)
        if motion_score < 0.2:
            reasons.append("insufficient_micro_movement")

        focus_support = float(np.clip(blur_score / 120.0, 0.0, 1.0))
        if focus_support < 0.2:
            reasons.append("capture_too_blurry_for_liveness")

        score = (
            0.4 * capture_source_score
            + 0.3 * motion_score
            + 0.2 * anti_screen_score
            + 0.1 * focus_support
        )

        return LivenessAssessment(
            score=float(np.clip(score, 0.0, 1.0)),
            reasons=reasons,
            metrics={
                "capture_source_score": capture_source_score,
                "motion_score": motion_score,
                "anti_screen_score": anti_screen_score,
                "focus_support": focus_support,
                "burst_frame_count": float(len(burst_images)),
            },
        )

