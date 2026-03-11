"""initial schema

Revision ID: 0001_initial
Revises:
Create Date: 2026-03-11 19:00:00.000000
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    user_role = sa.Enum("admin", "operator", name="user_role")
    person_status = sa.Enum("active", "inactive", "archived", name="person_status")
    scan_result_type = sa.Enum(
        "match_found", "no_match", "capture_invalid", "liveness_failed", name="scan_result_type"
    )
    enrollment_action_type = sa.Enum(
        "created",
        "updated",
        "enrollment_added",
        "enrollment_deleted",
        "person_deactivated",
        "person_reactivated",
        "person_archived",
        "person_deleted",
        name="enrollment_action_type",
    )
    audit_event_type = sa.Enum(
        "auth_login_success",
        "auth_login_failed",
        "auth_logout",
        "settings_updated",
        "person_duplicate_override",
        name="audit_event_type",
    )

    bind = op.get_bind()
    user_role.create(bind, checkfirst=True)
    person_status.create(bind, checkfirst=True)
    scan_result_type.create(bind, checkfirst=True)
    enrollment_action_type.create(bind, checkfirst=True)
    audit_event_type.create(bind, checkfirst=True)

    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("password_hash", sa.String(length=512), nullable=False),
        sa.Column("role", user_role, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_users")),
        sa.UniqueConstraint("email", name=op.f("uq_users_email")),
    )
    op.create_index(op.f("ix_users_email"), "users", ["email"], unique=False)

    op.create_table(
        "auth_sessions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("token_hash", sa.String(length=128), nullable=False),
        sa.Column("csrf_token", sa.String(length=128), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ip_address", sa.String(length=64), nullable=True),
        sa.Column("user_agent", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_auth_sessions_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_auth_sessions")),
        sa.UniqueConstraint("token_hash", name=op.f("uq_auth_sessions_token_hash")),
    )
    op.create_index(op.f("ix_auth_sessions_token_hash"), "auth_sessions", ["token_hash"], unique=True)
    op.create_index(op.f("ix_auth_sessions_user_id"), "auth_sessions", ["user_id"], unique=False)

    op.create_table(
        "people",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("full_name", sa.String(length=255), nullable=False),
        sa.Column("nickname", sa.String(length=255), nullable=True),
        sa.Column("reference_code", sa.String(length=128), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("status", person_status, nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], name=op.f("fk_people_created_by_users"), ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_people")),
        sa.UniqueConstraint("reference_code", name=op.f("uq_people_reference_code")),
    )
    op.create_index(op.f("ix_people_created_by"), "people", ["created_by"], unique=False)
    op.create_index(op.f("ix_people_full_name"), "people", ["full_name"], unique=False)
    op.create_index(op.f("ix_people_reference_code"), "people", ["reference_code"], unique=False)
    op.create_index(op.f("ix_people_status"), "people", ["status"], unique=False)

    op.create_table(
        "settings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("threshold_match", sa.Float(), nullable=False),
        sa.Column("threshold_duplicate", sa.Float(), nullable=False),
        sa.Column("threshold_liveness", sa.Float(), nullable=False),
        sa.Column("max_image_size_mb", sa.Integer(), nullable=False),
        sa.Column("min_face_size", sa.Integer(), nullable=False),
        sa.Column("require_live_capture", sa.Boolean(), nullable=False),
        sa.Column("store_scan_captures", sa.Boolean(), nullable=False),
        sa.Column("review_debug_enabled", sa.Boolean(), nullable=False),
        sa.Column("updated_by", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["updated_by"], ["users.id"], name=op.f("fk_settings_updated_by_users"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_settings")),
    )

    op.create_table(
        "person_images",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("person_id", sa.Uuid(), nullable=False),
        sa.Column("storage_path", sa.String(length=500), nullable=False),
        sa.Column("checksum", sa.String(length=64), nullable=False),
        sa.Column("width", sa.Integer(), nullable=False),
        sa.Column("height", sa.Integer(), nullable=False),
        sa.Column("mime_type", sa.String(length=64), nullable=False),
        sa.Column("face_detected", sa.Boolean(), nullable=False),
        sa.Column("quality_score", sa.Float(), nullable=False),
        sa.Column("is_primary", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["person_id"], ["people.id"], name=op.f("fk_person_images_person_id_people"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_person_images")),
    )
    op.create_index(op.f("ix_person_images_checksum"), "person_images", ["checksum"], unique=False)
    op.create_index(op.f("ix_person_images_person_id"), "person_images", ["person_id"], unique=False)

    op.create_table(
        "face_embeddings",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("person_id", sa.Uuid(), nullable=False),
        sa.Column("person_image_id", sa.Uuid(), nullable=True),
        sa.Column("embedding_ciphertext", sa.Text(), nullable=False),
        sa.Column("model_name", sa.String(length=128), nullable=False),
        sa.Column("model_version", sa.String(length=128), nullable=False),
        sa.Column("quality_score", sa.Float(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["person_id"], ["people.id"], name=op.f("fk_face_embeddings_person_id_people"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["person_image_id"], ["person_images.id"], name=op.f("fk_face_embeddings_person_image_id_person_images"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_face_embeddings")),
    )
    op.create_index(op.f("ix_face_embeddings_person_id"), "face_embeddings", ["person_id"], unique=False)
    op.create_index(op.f("ix_face_embeddings_person_image_id"), "face_embeddings", ["person_image_id"], unique=False)

    op.create_table(
        "scan_logs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("scanned_by", sa.Uuid(), nullable=True),
        sa.Column("matched_person_id", sa.Uuid(), nullable=True),
        sa.Column("result_type", scan_result_type, nullable=False),
        sa.Column("confidence_score", sa.Float(), nullable=True),
        sa.Column("liveness_score", sa.Float(), nullable=True),
        sa.Column("rejection_reason", sa.Text(), nullable=True),
        sa.Column("capture_storage_path", sa.String(length=500), nullable=True),
        sa.Column("request_id", sa.String(length=64), nullable=True),
        sa.Column("source_ip", sa.String(length=64), nullable=True),
        sa.Column("captured_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["matched_person_id"], ["people.id"], name=op.f("fk_scan_logs_matched_person_id_people"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["scanned_by"], ["users.id"], name=op.f("fk_scan_logs_scanned_by_users"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_scan_logs")),
    )
    op.create_index(op.f("ix_scan_logs_matched_person_id"), "scan_logs", ["matched_person_id"], unique=False)
    op.create_index(op.f("ix_scan_logs_request_id"), "scan_logs", ["request_id"], unique=False)
    op.create_index(op.f("ix_scan_logs_result_type"), "scan_logs", ["result_type"], unique=False)
    op.create_index(op.f("ix_scan_logs_scanned_by"), "scan_logs", ["scanned_by"], unique=False)

    op.create_table(
        "enrollment_logs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("person_id", sa.Uuid(), nullable=True),
        sa.Column("action_type", enrollment_action_type, nullable=False),
        sa.Column("performed_by", sa.Uuid(), nullable=True),
        sa.Column("metadata_json", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["performed_by"], ["users.id"], name=op.f("fk_enrollment_logs_performed_by_users"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["person_id"], ["people.id"], name=op.f("fk_enrollment_logs_person_id_people"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_enrollment_logs")),
    )
    op.create_index(op.f("ix_enrollment_logs_action_type"), "enrollment_logs", ["action_type"], unique=False)
    op.create_index(op.f("ix_enrollment_logs_performed_by"), "enrollment_logs", ["performed_by"], unique=False)
    op.create_index(op.f("ix_enrollment_logs_person_id"), "enrollment_logs", ["person_id"], unique=False)

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("actor_user_id", sa.Uuid(), nullable=True),
        sa.Column("event_type", audit_event_type, nullable=False),
        sa.Column("entity_type", sa.String(length=64), nullable=False),
        sa.Column("entity_id", sa.String(length=64), nullable=True),
        sa.Column("success", sa.Boolean(), nullable=False),
        sa.Column("metadata_json", sa.JSON(), nullable=False),
        sa.Column("ip_address", sa.String(length=64), nullable=True),
        sa.Column("request_id", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["actor_user_id"], ["users.id"], name=op.f("fk_audit_logs_actor_user_id_users"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_audit_logs")),
    )
    op.create_index(op.f("ix_audit_logs_actor_user_id"), "audit_logs", ["actor_user_id"], unique=False)
    op.create_index(op.f("ix_audit_logs_entity_id"), "audit_logs", ["entity_id"], unique=False)
    op.create_index(op.f("ix_audit_logs_entity_type"), "audit_logs", ["entity_type"], unique=False)
    op.create_index(op.f("ix_audit_logs_event_type"), "audit_logs", ["event_type"], unique=False)
    op.create_index(op.f("ix_audit_logs_request_id"), "audit_logs", ["request_id"], unique=False)


def downgrade() -> None:
    op.drop_table("audit_logs")
    op.drop_table("enrollment_logs")
    op.drop_table("scan_logs")
    op.drop_table("face_embeddings")
    op.drop_table("person_images")
    op.drop_table("settings")
    op.drop_table("people")
    op.drop_table("auth_sessions")
    op.drop_table("users")

    bind = op.get_bind()
    sa.Enum(name="audit_event_type").drop(bind, checkfirst=True)
    sa.Enum(name="enrollment_action_type").drop(bind, checkfirst=True)
    sa.Enum(name="scan_result_type").drop(bind, checkfirst=True)
    sa.Enum(name="person_status").drop(bind, checkfirst=True)
    sa.Enum(name="user_role").drop(bind, checkfirst=True)

