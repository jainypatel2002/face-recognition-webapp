from __future__ import annotations

from enum import Enum


class UserRole(str, Enum):
    ADMIN = "admin"
    OPERATOR = "operator"


class PersonStatus(str, Enum):
    ACTIVE = "active"
    INACTIVE = "inactive"
    ARCHIVED = "archived"


class ScanResultType(str, Enum):
    MATCH_FOUND = "match_found"
    NO_MATCH = "no_match"
    CAPTURE_INVALID = "capture_invalid"
    LIVENESS_FAILED = "liveness_failed"


class EnrollmentActionType(str, Enum):
    CREATED = "created"
    UPDATED = "updated"
    ENROLLMENT_ADDED = "enrollment_added"
    ENROLLMENT_DELETED = "enrollment_deleted"
    PERSON_DEACTIVATED = "person_deactivated"
    PERSON_REACTIVATED = "person_reactivated"
    PERSON_ARCHIVED = "person_archived"
    PERSON_DELETED = "person_deleted"


class AuditEventType(str, Enum):
    AUTH_LOGIN_SUCCESS = "auth_login_success"
    AUTH_LOGIN_FAILED = "auth_login_failed"
    AUTH_LOGOUT = "auth_logout"
    SETTINGS_UPDATED = "settings_updated"
    PERSON_DUPLICATE_OVERRIDE = "person_duplicate_override"

