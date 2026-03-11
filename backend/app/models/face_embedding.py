from __future__ import annotations

from sqlalchemy import Float, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, CreatedAtMixin, UUIDMixin


class FaceEmbedding(UUIDMixin, CreatedAtMixin, Base):
    __tablename__ = "face_embeddings"

    person_id: Mapped[str] = mapped_column(ForeignKey("people.id", ondelete="CASCADE"), nullable=False, index=True)
    person_image_id: Mapped[str | None] = mapped_column(
        ForeignKey("person_images.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    embedding_ciphertext: Mapped[str] = mapped_column(Text, nullable=False)
    model_name: Mapped[str] = mapped_column(String(128), nullable=False)
    model_version: Mapped[str] = mapped_column(String(128), nullable=False)
    quality_score: Mapped[float] = mapped_column(Float, nullable=False)

    person = relationship("Person", back_populates="embeddings")
    person_image = relationship("PersonImage", back_populates="embeddings")

