from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import enforce_csrf_protection, require_roles
from app.core.database import get_db
from app.core.exceptions import ApiError
from app.core.security import decrypt_embedding, encrypt_embedding
from app.models.enums import AuditEventType, EnrollmentActionType, PersonStatus, UserRole
from app.models.face_embedding import FaceEmbedding
from app.models.person import Person
from app.models.person_image import PersonImage
from app.models.user import User
from app.schemas.people import EnrollmentBatchResponse, EnrollmentItemResult
from app.services.audit import log_audit, log_enrollment
from app.services.face_engine import GalleryEntry, face_engine
from app.services.image_processing import ImageProcessor
from app.services.settings import get_or_create_settings
from app.services.storage import StorageService

router = APIRouter(tags=["enrollment"])


def _get_gallery(db: Session, *, exclude_person_id: UUID | None = None) -> list[GalleryEntry]:
    people = db.scalars(select(Person).where(Person.status == PersonStatus.ACTIVE)).all()
    gallery: list[GalleryEntry] = []
    for person in people:
        if exclude_person_id and person.id == exclude_person_id:
            continue
        embeddings = [decrypt_embedding(item.embedding_ciphertext) for item in person.embeddings]
        if embeddings:
            thumbnail = person.images[0].storage_path if person.images else None
            gallery.append(
                GalleryEntry(
                    person_id=person.id,
                    full_name=person.full_name,
                    nickname=person.nickname,
                    thumbnail_path=thumbnail,
                    embeddings=embeddings,
                )
            )
    return gallery


async def _handle_enrollment(
    *,
    person: Person,
    files: list[UploadFile],
    override_duplicate: bool,
    source: str,
    request: Request,
    db: Session,
    current_user: User,
) -> EnrollmentBatchResponse:
    settings = get_or_create_settings(db)
    processor = ImageProcessor(max_size_mb=settings.max_image_size_mb)
    storage = StorageService()
    gallery = _get_gallery(db, exclude_person_id=person.id)

    items: list[EnrollmentItemResult] = []
    accepted = 0

    for file in files:
        try:
            processed = await processor.read_upload(file)
            embedding, quality = face_engine.enroll_face(
                person.id,
                processed.image,
                blur_score=processed.blur_score,
                brightness=processed.brightness,
                min_face_size=settings.min_face_size,
            )
            duplicate_candidates = face_engine.compare_embedding_to_gallery(embedding, gallery)
            duplicate_match = duplicate_candidates[0] if duplicate_candidates else None
            if duplicate_match and duplicate_match.score >= settings.threshold_duplicate and not override_duplicate:
                items.append(
                    EnrollmentItemResult(
                        filename=file.filename or "capture.jpg",
                        accepted=False,
                        reason="duplicate_face_detected",
                        quality_score=quality.score,
                        duplicate_match=duplicate_match.full_name,
                    )
                )
                continue

            storage_path = storage.save_person_image(person.id, processed.normalized_bytes)
            person_image = PersonImage(
                person_id=person.id,
                storage_path=storage_path,
                checksum=storage.checksum(processed.normalized_bytes),
                width=processed.width,
                height=processed.height,
                mime_type=processed.mime_type,
                face_detected=True,
                quality_score=quality.score,
                is_primary=not person.images,
            )
            db.add(person_image)
            db.flush()

            face_embedding = FaceEmbedding(
                person_id=person.id,
                person_image_id=person_image.id,
                embedding_ciphertext=encrypt_embedding(embedding),
                model_name="insightface",
                model_version=settings.face_model_name,
                quality_score=quality.score,
            )
            db.add(face_embedding)
            db.flush()
            accepted += 1

            items.append(
                EnrollmentItemResult(
                    filename=file.filename or "capture.jpg",
                    accepted=True,
                    image_id=person_image.id,
                    embedding_id=face_embedding.id,
                    quality_score=quality.score,
                    duplicate_match=duplicate_match.full_name if duplicate_match else None,
                )
            )
        except ValueError as exc:
            items.append(
                EnrollmentItemResult(
                    filename=file.filename or "capture.jpg",
                    accepted=False,
                    reason=str(exc).split(",")[0],
                )
            )
        except ApiError as exc:
            items.append(
                EnrollmentItemResult(
                    filename=file.filename or "capture.jpg",
                    accepted=False,
                    reason=exc.message,
                )
            )

    if accepted == 0:
        raise ApiError(
            "No enrollment images passed validation",
            status_code=422,
            details={"items": [item.model_dump() for item in items]},
        )

    log_enrollment(
        db,
        person_id=str(person.id),
        action_type=EnrollmentActionType.ENROLLMENT_ADDED,
        actor=current_user,
        metadata_json={
            "accepted_count": accepted,
            "rejected_count": len(items) - accepted,
            "source": source,
        },
    )
    if override_duplicate:
        log_audit(
            db,
            event_type=AuditEventType.PERSON_DUPLICATE_OVERRIDE,
            entity_type="person",
            entity_id=str(person.id),
            success=True,
            actor=current_user,
            request=request,
            metadata_json={"source": source},
        )

    db.commit()
    db.refresh(person)
    from app.api.routes.people import get_person

    detail = get_person(person.id, db, current_user)
    return EnrollmentBatchResponse(
        person=detail,
        accepted_count=accepted,
        rejected_count=len(items) - accepted,
        items=items,
        duplicate_override_used=override_duplicate,
    )


@router.post(
    "/people/{person_id}/enrollments/capture",
    response_model=EnrollmentBatchResponse,
    dependencies=[Depends(enforce_csrf_protection)],
)
async def capture_enrollment(
    person_id: UUID,
    request: Request,
    files: list[UploadFile] = File(...),
    override_duplicate: bool = Form(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
) -> EnrollmentBatchResponse:
    person = db.get(Person, person_id)
    if not person:
        raise ApiError("Person not found", status_code=404)
    if person.status == PersonStatus.ARCHIVED:
        raise ApiError("Archived people cannot receive new enrollments", status_code=409)
    return await _handle_enrollment(
        person=person,
        files=files,
        override_duplicate=override_duplicate,
        source="capture",
        request=request,
        db=db,
        current_user=current_user,
    )


@router.post(
    "/people/{person_id}/enrollments/upload",
    response_model=EnrollmentBatchResponse,
    dependencies=[Depends(enforce_csrf_protection)],
)
async def upload_enrollment(
    person_id: UUID,
    request: Request,
    files: list[UploadFile] = File(...),
    override_duplicate: bool = Form(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
) -> EnrollmentBatchResponse:
    person = db.get(Person, person_id)
    if not person:
        raise ApiError("Person not found", status_code=404)
    if person.status == PersonStatus.ARCHIVED:
        raise ApiError("Archived people cannot receive new enrollments", status_code=409)
    return await _handle_enrollment(
        person=person,
        files=files,
        override_duplicate=override_duplicate,
        source="upload",
        request=request,
        db=db,
        current_user=current_user,
    )


@router.get("/people/{person_id}/enrollments")
def get_enrollments(
    person_id: UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
) -> dict[str, list[dict]]:
    person = db.get(Person, person_id)
    if not person:
        raise ApiError("Person not found", status_code=404)
    items = [
        {
            "image_id": str(image.id),
            "storage_path": image.storage_path,
            "quality_score": image.quality_score,
            "embedding_count": len(image.embeddings),
            "created_at": image.created_at,
        }
        for image in person.images
    ]
    return {"items": items}


@router.delete("/enrollments/{enrollment_id}", dependencies=[Depends(enforce_csrf_protection)])
def delete_enrollment(
    enrollment_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
) -> dict[str, str]:
    image = db.get(PersonImage, enrollment_id)
    if not image:
        raise ApiError("Enrollment not found", status_code=404)
    person_id = image.person_id
    StorageService().delete_path(image.storage_path)
    db.delete(image)
    log_enrollment(
        db,
        person_id=str(person_id),
        action_type=EnrollmentActionType.ENROLLMENT_DELETED,
        actor=current_user,
        metadata_json={"enrollment_id": str(enrollment_id)},
    )
    db.commit()
    return {"message": "Enrollment deleted"}
