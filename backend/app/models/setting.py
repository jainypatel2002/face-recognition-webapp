from __future__ import annotations

from sqlalchemy import Boolean, Float, ForeignKey, Integer
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin


class Setting(TimestampMixin, Base):
    __tablename__ = "settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    threshold_match: Mapped[float] = mapped_column(Float, nullable=False)
    threshold_duplicate: Mapped[float] = mapped_column(Float, nullable=False)
    threshold_liveness: Mapped[float] = mapped_column(Float, nullable=False)
    max_image_size_mb: Mapped[int] = mapped_column(Integer, nullable=False)
    min_face_size: Mapped[int] = mapped_column(Integer, nullable=False)
    require_live_capture: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    store_scan_captures: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    review_debug_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    updated_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    updater = relationship("User")

