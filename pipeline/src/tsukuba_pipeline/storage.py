import hashlib
import mimetypes
from dataclasses import dataclass, field
from datetime import datetime
from typing import Protocol

import httpx


def content_hash(body: bytes) -> str:
    return hashlib.sha256(body).hexdigest()


def storage_path(source_slug: str, fetched_at: datetime, digest: str, content_type: str | None) -> str:
    extension = mimetypes.guess_extension((content_type or "").split(";")[0].strip()) or ".bin"
    return f"{source_slug}/{fetched_at:%Y/%m/%d}/{digest}{extension}"


class RawStore(Protocol):
    def put(self, path: str, body: bytes, content_type: str | None) -> None: ...


@dataclass
class MemoryStore:
    objects: dict[str, bytes] = field(default_factory=dict)

    def put(self, path: str, body: bytes, content_type: str | None) -> None:
        self.objects[path] = body


@dataclass
class SupabaseStore:
    client: httpx.Client
    supabase_url: str
    service_role_key: str
    bucket: str = "raw-documents"

    def put(self, path: str, body: bytes, content_type: str | None) -> None:
        response = self.client.post(
            f"{self.supabase_url}/storage/v1/object/{self.bucket}/{path}",
            content=body,
            headers={
                "Authorization": f"Bearer {self.service_role_key}",
                "apikey": self.service_role_key,
                "Content-Type": content_type or "application/octet-stream",
                "x-upsert": "true",
            },
        )
        response.raise_for_status()
