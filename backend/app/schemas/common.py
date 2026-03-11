from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class ApiSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class MessageResponse(ApiSchema):
    message: str


class IdResponse(ApiSchema):
    id: UUID


class Timestamped(ApiSchema):
    created_at: datetime

