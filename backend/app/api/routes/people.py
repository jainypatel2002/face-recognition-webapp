from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import enforce_csrf_protection, require_roles
from app.core.database import get_db
from app.core.exceptions import ApiError
from app.models.enums import EnrollmentActionType, PersonStatus, UserRole
from app.models.face_embedding import FaceEmbedding
from app.models.person import Person
from app.models.person_image import PersonImage
from app.models.user import User
from app.schemas.people import PeopleListResponse, PersonCreateRequest, PersonDetail, PersonSummary, PersonUpdateRequest
from app.services.audit import log_enrollment
from app.services.storage import StorageService

router = APIRouter(prefix="/people", tags=["people"])
storage = StorageService()


def _person_summary_query():
    return (
        select(
            Person,
            func.count(func.distinct(PersonImage.id)).label("enrollment_count"),
            func.count(func.distinct(FaceEmbedding.id)).label("embedding_count"),
        )
        .outerjoin(PersonImage, PersonImage.person_id == Person.id)
        .outerjoin(FaceEmbedding, FaceEmbedding.person_id == Person.id)
        .group_by(Person.id)
    )


@router.get("", response_model=PeopleListResponse)
def list_people(
    q: str | None = None,
    status_filter: Annotated[PersonStatus | None, Query(alias="status")] = None,
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
) -> PeopleListResponse:
    query = _person_summary_query()
    if q:
        like = f"%{q.strip()}%"
        query = query.where(
            or_(Person.full_name.ilike(like), Person.nickname.ilike(like), Person.reference_code.ilike(like))
        )
    if status_filter:
        query = query.where(Person.status == status_filter)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.execute(query.order_by(Person.created_at.desc()).offset(offset).limit(limit)).all()

    items = [
        PersonSummary(
            id=person.id,
            full_name=person.full_name,
            nickname=person.nickname,
            reference_code=person.reference_code,
            status=person.status,
            created_at=person.created_at,
            updated_at=person.updated_at,
            enrollment_count=enrollment_count,
            embedding_count=embedding_count,
        )
        for person, enrollment_count, embedding_count in rows
    ]
    return PeopleListResponse(items=items, total=total)


@router.post("", response_model=PersonDetail, status_code=status.HTTP_201_CREATED, dependencies=[Depends(enforce_csrf_protection)])
def create_person(
    payload: PersonCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
) -> PersonDetail:
    if payload.reference_code:
        existing = db.scalar(select(Person).where(Person.reference_code == payload.reference_code))
        if existing:
            raise ApiError("Reference code already exists", status_code=409)

    person = Person(
        full_name=payload.full_name.strip(),
        nickname=payload.nickname.strip() if payload.nickname else None,
        reference_code=payload.reference_code.strip() if payload.reference_code else None,
        notes=payload.notes.strip() if payload.notes else None,
        status=payload.status,
        created_by=current_user.id,
    )
    db.add(person)
    db.flush()
    log_enrollment(
        db,
        person_id=str(person.id),
        action_type=EnrollmentActionType.CREATED,
        actor=current_user,
        metadata_json={"full_name": person.full_name},
    )
    db.commit()
    db.refresh(person)
    return PersonDetail(
        **PersonSummary.model_validate(person).model_dump(),
        notes=person.notes,
        images=[],
    )


@router.get("/{person_id}", response_model=PersonDetail)
def get_person(
    person_id: UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
) -> PersonDetail:
    person = db.get(Person, person_id)
    if not person:
        raise ApiError("Person not found", status_code=404)
    images = db.scalars(
        select(PersonImage).where(PersonImage.person_id == person.id).order_by(PersonImage.created_at.desc())
    ).all()
    return PersonDetail(
        **PersonSummary(
            id=person.id,
            full_name=person.full_name,
            nickname=person.nickname,
            reference_code=person.reference_code,
            status=person.status,
            created_at=person.created_at,
            updated_at=person.updated_at,
            enrollment_count=len(images),
            embedding_count=len(person.embeddings),
        ).model_dump(),
        notes=person.notes,
        images=images,
    )


@router.patch("/{person_id}", response_model=PersonDetail, dependencies=[Depends(enforce_csrf_protection)])
def update_person(
    person_id: UUID,
    payload: PersonUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
) -> PersonDetail:
    person = db.get(Person, person_id)
    if not person:
        raise ApiError("Person not found", status_code=404)

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if isinstance(value, str):
            value = value.strip() or None
        setattr(person, field, value)
    db.add(person)

    action = EnrollmentActionType.UPDATED
    if payload.status == PersonStatus.INACTIVE:
        action = EnrollmentActionType.PERSON_DEACTIVATED
    elif payload.status == PersonStatus.ACTIVE:
        action = EnrollmentActionType.PERSON_REACTIVATED
    elif payload.status == PersonStatus.ARCHIVED:
        action = EnrollmentActionType.PERSON_ARCHIVED

    log_enrollment(
        db,
        person_id=str(person.id),
        action_type=action,
        actor=current_user,
        metadata_json=updates,
    )
    db.commit()
    db.refresh(person)
    return get_person(person_id, db, current_user)


@router.delete("/{person_id}", dependencies=[Depends(enforce_csrf_protection)])
def delete_person(
    person_id: UUID,
    hard_delete: bool = False,
    request: Request | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
) -> dict[str, str]:
    person = db.get(Person, person_id)
    if not person:
        raise ApiError("Person not found", status_code=404)

    if hard_delete:
        for image in person.images:
            storage.delete_path(image.storage_path)
        db.delete(person)
        action = EnrollmentActionType.PERSON_DELETED
        message = "Person deleted"
    else:
        person.status = PersonStatus.ARCHIVED
        db.add(person)
        action = EnrollmentActionType.PERSON_ARCHIVED
        message = "Person archived"

    log_enrollment(
        db,
        person_id=str(person.id),
        action_type=action,
        actor=current_user,
        metadata_json={"hard_delete": hard_delete, "request_id": getattr(request.state, "request_id", None) if request else None},
    )
    db.commit()
    return {"message": message}
