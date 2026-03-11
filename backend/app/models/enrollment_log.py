from __future__ import annotations

from sqlalchemy import Enum, ForeignKey, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, CreatedAtMixin, UUIDMixin
from app.models.enums import EnrollmentActionType


class EnrollmentLog(UUIDMixin, CreatedAtMixin, Base):
    __tablename__ = "enrollment_logs"

    person_id: Mapped[str | None] = mapped_column(ForeignKey("people.id", ondelete="SET NULL"), nullable=True, index=True)
    action_type: Mapped[EnrollmentActionType] = mapped_column(
        Enum(EnrollmentActionType, name="enrollment_action_type"),
        nullable=False,
        index=True,
    )
    performed_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    metadata_json: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)

    person = relationship("Person", back_populates="enrollment_logs")
    actor = relationship("User")

