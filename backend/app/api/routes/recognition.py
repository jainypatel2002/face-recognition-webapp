from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import enforce_scan_rate_limit, require_roles
from app.core.database import get_db
from app.core.security import decrypt_embedding
from app.models.enums import PersonStatus, ScanResultType, UserRole
from app.models.person import Person
from app.models.user import User
from app.schemas.recognition import (
    PrecheckResponse,
    QualityMetrics,
    RecognitionMatchedPerson,
    RecognitionPublicSettings,
    RecognitionScanResponse,
)
from app.services.audit import log_scan
from app.services.face_engine import GalleryEntry, face_engine
from app.services.image_processing import ImageProcessor
from app.services.liveness import HeuristicLivenessService
from app.services.settings import get_or_create_settings
from app.services.storage import StorageService

router = APIRouter(prefix="/recognition", tags=["recognition"])
liveness_service = HeuristicLivenessService()


def _load_gallery(db: Session) -> list[GalleryEntry]:
    people = db.scalars(select(Person).where(Person.status == PersonStatus.ACTIVE)).all()
    gallery: list[GalleryEntry] = []
    for person in people:
        embeddings = [decrypt_embedding(item.embedding_ciphertext) for item in person.embeddings]
        if embeddings:
            gallery.append(
                GalleryEntry(
                    person_id=person.id,
                    full_name=person.full_name,
                    nickname=person.nickname,
                    thumbnail_path=person.images[0].storage_path if person.images else None,
                    embeddings=embeddings,
                )
            )
    return gallery


async def _collect_burst_landmarks(processor: ImageProcessor, files: list[UploadFile], min_face_size: int) -> tuple[list, list]:
    burst_images = []
    burst_landmarks = []
    for file in files:
        processed = await processor.read_upload(file)
        faces = face_engine.detect_face(processed.image)
        if len(faces) == 1 and faces[0].face_size >= min_face_size:
            burst_images.append(processed.image)
            burst_landmarks.append(faces[0].landmarks)
    return burst_images, burst_landmarks


@router.post("/precheck", response_model=PrecheckResponse)
async def precheck(
    request: Request,
    image: UploadFile = File(...),
    liveness_frames: list[UploadFile] | None = File(default=None),
    capture_mode: str = Form(default="live_camera"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
    rate_limit_ok: None = Depends(enforce_scan_rate_limit),
) -> PrecheckResponse:
    del request, current_user, rate_limit_ok
    settings = get_or_create_settings(db)
    processor = ImageProcessor(max_size_mb=settings.max_image_size_mb)
    processed = await processor.read_upload(image)
    quality = face_engine.validate_single_face(
        processed.image,
        blur_score=processed.blur_score,
        brightness=processed.brightness,
        min_face_size=settings.min_face_size,
    )
    if not quality.detected_face:
        return PrecheckResponse(
            valid=False,
            liveness_score=0.0,
            quality=QualityMetrics(
                blur_score=quality.blur_score,
                brightness=quality.brightness,
                face_size_px=quality.face_size_px,
                pose_score=quality.pose_score,
                reasons=quality.reasons,
            ),
            reason=quality.reasons[0],
        )

    burst_images, burst_landmarks = await _collect_burst_landmarks(
        processor,
        liveness_frames or [],
        settings.min_face_size,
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
    valid = quality.valid and liveness.score >= settings.threshold_liveness
    reason = None
    if not quality.valid:
        reason = quality.reasons[0]
    elif liveness.score < settings.threshold_liveness:
        reason = "liveness_failed"

    return PrecheckResponse(
        valid=valid,
        liveness_score=liveness.score,
        quality=QualityMetrics(
            blur_score=quality.blur_score,
            brightness=quality.brightness,
            face_size_px=quality.face_size_px,
            pose_score=quality.pose_score,
            reasons=quality.reasons + liveness.reasons,
        ),
        reason=reason,
    )


@router.post("/scan", response_model=RecognitionScanResponse)
async def scan(
    request: Request,
    image: UploadFile = File(...),
    liveness_frames: list[UploadFile] | None = File(default=None),
    capture_mode: str = Form(default="live_camera"),
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
    rate_limit_ok: None = Depends(enforce_scan_rate_limit),
) -> RecognitionScanResponse:
    del rate_limit_ok
    settings = get_or_create_settings(db)
    processor = ImageProcessor(max_size_mb=settings.max_image_size_mb)
    storage = StorageService()
    processed = await processor.read_upload(image)

    quality = face_engine.validate_single_face(
        processed.image,
        blur_score=processed.blur_score,
        brightness=processed.brightness,
        min_face_size=settings.min_face_size,
    )
    capture_path = storage.save_scan_capture(processed.normalized_bytes) if settings.store_scan_captures else None

    if not quality.valid or not quality.detected_face:
        log_record = log_scan(
            db,
            actor=actor,
            request=request,
            result_type=ScanResultType.CAPTURE_INVALID,
            confidence_score=None,
            liveness_score=None,
            rejection_reason=quality.reasons[0],
            matched_person_id=None,
            capture_storage_path=capture_path,
        )
        db.commit()
        return RecognitionScanResponse(
            result_type=ScanResultType.CAPTURE_INVALID,
            confidence_score=None,
            liveness_score=None,
            reason=quality.reasons[0],
            matched_person=None,
            timestamp=datetime.now(timezone.utc),
            scan_log_id=log_record.id,
            review={"quality_reasons": quality.reasons} if settings.review_debug_enabled and actor.role == UserRole.ADMIN else None,
        )

    burst_images, burst_landmarks = await _collect_burst_landmarks(
        processor,
        liveness_frames or [],
        settings.min_face_size,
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
    if liveness.score < settings.threshold_liveness:
        log_record = log_scan(
            db,
            actor=actor,
            request=request,
            result_type=ScanResultType.LIVENESS_FAILED,
            confidence_score=None,
            liveness_score=liveness.score,
            rejection_reason="liveness_failed",
            matched_person_id=None,
            capture_storage_path=capture_path,
        )
        db.commit()
        return RecognitionScanResponse(
            result_type=ScanResultType.LIVENESS_FAILED,
            confidence_score=None,
            liveness_score=liveness.score,
            reason="Liveness check failed",
            matched_person=None,
            timestamp=datetime.now(timezone.utc),
            scan_log_id=log_record.id,
            review={"liveness_reasons": liveness.reasons} if settings.review_debug_enabled and actor.role == UserRole.ADMIN else None,
        )

    embedding = quality.detected_face.embedding
    candidates = face_engine.compare_embedding_to_gallery(embedding, _load_gallery(db))
    best = candidates[0] if candidates else None

    if not best or best.score < settings.threshold_match:
        log_record = log_scan(
            db,
            actor=actor,
            request=request,
            result_type=ScanResultType.NO_MATCH,
            confidence_score=best.score if best else None,
            liveness_score=liveness.score,
            rejection_reason="no_match",
            matched_person_id=None,
            capture_storage_path=capture_path,
        )
        db.commit()
        return RecognitionScanResponse(
            result_type=ScanResultType.NO_MATCH,
            confidence_score=best.score if best else None,
            liveness_score=liveness.score,
            reason="No enrolled face passed the acceptance threshold",
            matched_person=None,
            timestamp=datetime.now(timezone.utc),
            scan_log_id=log_record.id,
            review={"top_scores": best.top_scores if best else []} if settings.review_debug_enabled and actor.role == UserRole.ADMIN else None,
        )

    log_record = log_scan(
        db,
        actor=actor,
        request=request,
        result_type=ScanResultType.MATCH_FOUND,
        confidence_score=best.score,
        liveness_score=liveness.score,
        rejection_reason=None,
        matched_person_id=best.person_id,
        capture_storage_path=capture_path,
    )
    db.commit()
    return RecognitionScanResponse(
        result_type=ScanResultType.MATCH_FOUND,
        confidence_score=best.score,
        liveness_score=liveness.score,
        reason=None,
        matched_person=RecognitionMatchedPerson(
            id=best.person_id,
            full_name=best.full_name,
            nickname=best.nickname,
            thumbnail_path=best.thumbnail_path,
        ),
        timestamp=datetime.now(timezone.utc),
        scan_log_id=log_record.id,
        review={"top_scores": best.top_scores} if settings.review_debug_enabled and actor.role == UserRole.ADMIN else None,
    )


@router.get("/settings", response_model=RecognitionPublicSettings)
def recognition_settings(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
) -> RecognitionPublicSettings:
    current = get_or_create_settings(db)
    return RecognitionPublicSettings(
        require_live_capture=current.require_live_capture,
        min_face_size=current.min_face_size,
        max_image_size_mb=current.max_image_size_mb,
        challenge_mode="burst-baseline",
    )
