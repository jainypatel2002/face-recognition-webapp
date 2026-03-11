from __future__ import annotations

from sqlalchemy import Enum, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDMixin
from app.models.enums import PersonStatus


class Person(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "people"

    full_name: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    nickname: Mapped[str | None] = mapped_column(String(255), nullable=True)
    reference_code: Mapped[str | None] = mapped_column(String(128), index=True, unique=True, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[PersonStatus] = mapped_column(
        Enum(PersonStatus, name="person_status"),
        nullable=False,
        default=PersonStatus.ACTIVE,
        index=True,
    )
    created_by: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)

    creator = relationship("User", back_populates="created_people")
    images = relationship("PersonImage", back_populates="person", cascade="all, delete-orphan")
    embeddings = relationship("FaceEmbedding", back_populates="person", cascade="all, delete-orphan")
    enrollment_logs = relationship("EnrollmentLog", back_populates="person", cascade="all, delete-orphan")

