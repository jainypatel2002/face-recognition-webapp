from __future__ import annotations

import base64

from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.api.deps import require_internal_secret, require_recognition_ready
from app.schemas.recognition import QualityMetrics, RecognitionServiceResponse
from app.services.face_engine import QualityAssessment, face_engine
from app.services.image_processing import ImageProcessor
from app.services.liveness import HeuristicLivenessService

router = APIRouter(tags=["recognition"])
liveness_service = HeuristicLivenessService()


async def _collect_burst_landmarks(
    processor: ImageProcessor,
    files: list[UploadFile],
    min_face_size: int,
) -> tuple[list, list]:
    burst_images = []
    burst_landmarks = []
    for file in files:
        processed = await processor.read_upload(file)
        faces = face_engine.detect_face(processed.image)
        if len(faces) == 1 and faces[0].face_size >= min_face_size:
            burst_images.append(processed.image)
            burst_landmarks.append(faces[0].landmarks)
    return burst_images, burst_landmarks


def _apply_quality_policy(quality: QualityAssessment, quality_checks_enabled: bool) -> QualityAssessment:
    if quality_checks_enabled or quality.detected_face is None:
        return quality

    return QualityAssessment(
        valid=True,
        score=quality.score,
        reasons=[],
        blur_score=quality.blur_score,
        brightness=quality.brightness,
        face_size_px=quality.face_size_px,
        pose_score=quality.pose_score,
        detected_face=quality.detected_face,
    )


def _encode_response(
    *,
    valid: bool,
    reason: str | None,
    processed,
    quality,
    liveness_score: float = 0.0,
    liveness_reasons: list[str] | None = None,
    embedding=None,
) -> RecognitionServiceResponse:
    return RecognitionServiceResponse(
        valid=valid,
        reason=reason,
        quality=QualityMetrics(
            blur_score=quality.blur_score,
            brightness=quality.brightness,
            face_size_px=quality.face_size_px,
            pose_score=quality.pose_score,
            reasons=quality.reasons,
        ),
        liveness_score=liveness_score,
        liveness_reasons=liveness_reasons or [],
        embedding=embedding.tolist() if embedding is not None else None,
        normalized_image_base64=base64.b64encode(processed.normalized_bytes).decode("utf-8"),
        mime_type="image/jpeg",
        width=processed.width,
        height=processed.height,
    )


@router.post(
    "/precheck",
    response_model=RecognitionServiceResponse,
    dependencies=[Depends(require_internal_secret), Depends(require_recognition_ready)],
)
async def precheck(
    image: UploadFile = File(...),
    liveness_frames: list[UploadFile] | None = File(default=None),
    capture_mode: str = Form(default="live_camera"),
    min_face_size: int = Form(default=160),
    max_image_size_mb: int = Form(default=6),
    quality_checks_enabled: bool = Form(default=True),
) -> RecognitionServiceResponse:
    processor = ImageProcessor(max_size_mb=max_image_size_mb)
    processed = await processor.read_upload(image)
    quality = face_engine.validate_single_face(
        processed.image,
        blur_score=processed.blur_score,
        brightness=processed.brightness,
        min_face_size=min_face_size,
    )

    if not quality.detected_face:
        return _encode_response(
            valid=False,
            reason=quality.reasons[0] if quality.reasons else "no_face_found",
            processed=processed,
            quality=quality,
        )

    quality = _apply_quality_policy(quality, quality_checks_enabled)

    burst_images, burst_landmarks = await _collect_burst_landmarks(
        processor,
        liveness_frames or [],
        min_face_size,
    )
    liveness = liveness_service.evaluate(
        primary_image=processed.image,
        reference_landmarks=quality.detected_face.landmarks,
        burst_images=burst_images,
        burst_landmarks=burst_landmarks,
        face_scale=quality.detected_face.face_size,
        capture_mode=capture_mode,
        blur_score=quality.blur_score,
    )

    liveness_threshold = 0.45 if capture_mode == "live_camera" and burst_images else 0.0
    valid = quality.valid and liveness.score >= liveness_threshold
    reason = None
    if not quality.valid:
        reason = quality.reasons[0]
    elif liveness.score < liveness_threshold:
        reason = "liveness_failed"

    return _encode_response(
        valid=valid,
        reason=reason,
        processed=processed,
        quality=quality,
        liveness_score=liveness.score,
        liveness_reasons=liveness.reasons,
    )


@router.post(
    "/enroll",
    response_model=RecognitionServiceResponse,
    dependencies=[Depends(require_internal_secret), Depends(require_recognition_ready)],
)
async def enroll(
    image: UploadFile = File(...),
    capture_mode: str = Form(default="file_upload"),
    min_face_size: int = Form(default=160),
    max_image_size_mb: int = Form(default=6),
    quality_checks_enabled: bool = Form(default=True),
) -> RecognitionServiceResponse:
    del capture_mode
    processor = ImageProcessor(max_size_mb=max_image_size_mb)
    processed = await processor.read_upload(image)
    quality = face_engine.validate_single_face(
        processed.image,
        blur_score=processed.blur_score,
        brightness=processed.brightness,
        min_face_size=min_face_size,
    )

    if not quality.detected_face:
        return _encode_response(
            valid=False,
            reason=quality.reasons[0] if quality.reasons else "invalid_capture",
            processed=processed,
            quality=quality,
        )

    quality = _apply_quality_policy(quality, quality_checks_enabled)
    if not quality.valid or not quality.detected_face:
        return _encode_response(
            valid=False,
            reason=quality.reasons[0] if quality.reasons else "invalid_capture",
            processed=processed,
            quality=quality,
        )

    return _encode_response(
        valid=True,
        reason=None,
        processed=processed,
        quality=quality,
        embedding=quality.detected_face.embedding,
    )


@router.post(
    "/recognize",
    response_model=RecognitionServiceResponse,
    dependencies=[Depends(require_internal_secret), Depends(require_recognition_ready)],
)
async def recognize(
    image: UploadFile = File(...),
    liveness_frames: list[UploadFile] | None = File(default=None),
    capture_mode: str = Form(default="live_camera"),
    min_face_size: int = Form(default=160),
    max_image_size_mb: int = Form(default=6),
    quality_checks_enabled: bool = Form(default=True),
) -> RecognitionServiceResponse:
    processor = ImageProcessor(max_size_mb=max_image_size_mb)
    processed = await processor.read_upload(image)
    quality = face_engine.validate_single_face(
        processed.image,
        blur_score=processed.blur_score,
        brightness=processed.brightness,
        min_face_size=min_face_size,
    )

    if not quality.detected_face:
        return _encode_response(
            valid=False,
            reason=quality.reasons[0] if quality.reasons else "no_face_found",
            processed=processed,
            quality=quality,
        )

    quality = _apply_quality_policy(quality, quality_checks_enabled)

    burst_images, burst_landmarks = await _collect_burst_landmarks(
        processor,
        liveness_frames or [],
        min_face_size,
    )
    liveness = liveness_service.evaluate(
        primary_image=processed.image,
        reference_landmarks=quality.detected_face.landmarks,
        burst_images=burst_images,
        burst_landmarks=burst_landmarks,
        face_scale=quality.detected_face.face_size,
        capture_mode=capture_mode,
        blur_score=quality.blur_score,
    )

    liveness_threshold = 0.45 if capture_mode == "live_camera" else 0.0
    valid = quality.valid and liveness.score >= liveness_threshold
    reason = None
    if not quality.valid:
        reason = quality.reasons[0]
    elif liveness.score < liveness_threshold:
        reason = "liveness_failed"

    return _encode_response(
        valid=valid,
        reason=reason,
        processed=processed,
        quality=quality,
        liveness_score=liveness.score,
        liveness_reasons=liveness.reasons,
        embedding=quality.detected_face.embedding if quality.detected_face else None,
    )
