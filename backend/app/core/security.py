from __future__ import annotations

import base64
import hashlib
import json
import secrets
from typing import Any

import numpy as np
from argon2 import PasswordHasher
from cryptography.fernet import Fernet

from app.core.config import get_settings

settings = get_settings()
password_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    return password_hasher.hash(f"{password}{settings.password_pepper}")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return password_hasher.verify(password_hash, f"{password}{settings.password_pepper}")
    except Exception:
        return False


def _get_fernet() -> Fernet:
    if settings.embedding_encryption_key:
        key = settings.embedding_encryption_key.encode("utf-8")
    else:
        digest = hashlib.sha256(settings.secret_key.encode("utf-8")).digest()
        key = base64.urlsafe_b64encode(digest)
    return Fernet(key)


def hash_token(token: str) -> str:
    material = f"{settings.secret_key}:{token}".encode("utf-8")
    return hashlib.sha256(material).hexdigest()


def generate_session_token() -> str:
    return secrets.token_urlsafe(48)


def generate_csrf_token() -> str:
    return secrets.token_urlsafe(32)


def encrypt_embedding(embedding: np.ndarray) -> str:
    payload = {
        "dtype": "float32",
        "shape": list(embedding.shape),
        "data": base64.b64encode(embedding.astype(np.float32).tobytes()).decode("utf-8"),
    }
    return _get_fernet().encrypt(json.dumps(payload).encode("utf-8")).decode("utf-8")


def decrypt_embedding(ciphertext: str) -> np.ndarray:
    payload = json.loads(_get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8"))
    raw = base64.b64decode(payload["data"].encode("utf-8"))
    return np.frombuffer(raw, dtype=np.float32).reshape(payload["shape"])


def scrub_sensitive_dict(data: dict[str, Any]) -> dict[str, Any]:
    redacted = dict(data)
    for key in ("password", "token", "authorization", "cookie"):
        if key in redacted:
            redacted[key] = "***"
    return redacted

