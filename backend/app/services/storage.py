from __future__ import annotations

import hashlib
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

from app.core.config import get_settings

settings = get_settings()


class StorageService:
    def __init__(self, root: Path | None = None) -> None:
        self.root = root or settings.storage_dir
        self.root.mkdir(parents=True, exist_ok=True)

    def _write(self, relative_path: Path, payload: bytes) -> str:
        absolute_path = self.root / relative_path
        absolute_path.parent.mkdir(parents=True, exist_ok=True)
        absolute_path.write_bytes(payload)
        return relative_path.as_posix()

    def checksum(self, payload: bytes) -> str:
        return hashlib.sha256(payload).hexdigest()

    def save_person_image(self, person_id: UUID, payload: bytes, extension: str = "jpg") -> str:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S")
        path = Path("people") / str(person_id) / f"{stamp}-{uuid4().hex}.{extension}"
        return self._write(path, payload)

    def save_scan_capture(self, payload: bytes, extension: str = "jpg") -> str:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S")
        path = Path("scans") / f"{stamp}-{uuid4().hex}.{extension}"
        return self._write(path, payload)

    def delete_path(self, storage_path: str | None) -> None:
        if not storage_path:
            return
        absolute = self.root / storage_path
        if absolute.exists():
            absolute.unlink()

