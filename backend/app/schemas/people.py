from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.enums import PersonStatus
from app.schemas.common import ApiSchema


class PersonCreateRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=255)
    nickname: str | None = Field(default=None, max_length=255)
    reference_code: str | None = Field(default=None, max_length=128)
    notes: str | None = None
    status: PersonStatus = PersonStatus.ACTIVE


class PersonUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=255)
    nickname: str | None = Field(default=None, max_length=255)
    reference_code: str | None = Field(default=None, max_length=128)
    notes: str | None = None
    status: PersonStatus | None = None


class PersonImageResponse(ApiSchema):
    id: UUID
    storage_path: str
    width: int
    height: int
    quality_score: float
    created_at: datetime
    is_primary: bool


class PersonSummary(ApiSchema):
    id: UUID
    full_name: str
    nickname: str | None
    reference_code: str | None
    status: PersonStatus
    created_at: datetime
    updated_at: datetime
    enrollment_count: int = 0
    embedding_count: int = 0


class PersonDetail(PersonSummary):
    notes: str | None
    images: list[PersonImageResponse] = Field(default_factory=list)


class PeopleListResponse(ApiSchema):
    items: list[PersonSummary]
    total: int


class EnrollmentItemResult(BaseModel):
    filename: str
    accepted: bool
    image_id: UUID | None = None
    embedding_id: UUID | None = None
    reason: str | None = None
    quality_score: float | None = None
    duplicate_match: str | None = None


class EnrollmentBatchResponse(ApiSchema):
    person: PersonDetail
    accepted_count: int
    rejected_count: int
    items: list[EnrollmentItemResult]
    duplicate_override_used: bool = False
