import json
from datetime import UTC, datetime
from typing import Literal

from tsukuba_pipeline.records import PlaceRecord


def _record(entry: dict, kind: Literal["facility", "workspace"]) -> PlaceRecord:
    fields = dict(entry)
    record = PlaceRecord(
        kind=kind,
        external_key=fields.pop("key"),
        verified_at=fields.pop("checked_at"),
        source_url=fields["official_url"],
        **fields,
    )
    if record.missing_required() or not record.category_slug or not record.evidence:
        raise ValueError(f"公開に要る項目か根拠がない: {record.external_key}")
    return record


def parse_hand_checked(
    body: bytes, kind: Literal["facility", "workspace"], now: datetime | None = None
) -> list[PlaceRecord]:
    records = [_record(entry, kind) for entry in json.loads(body)]
    if len({record.external_key for record in records}) != len(records):
        raise ValueError("同じkeyの場所がある")
    limit = now or datetime.now(UTC)
    future = [record.external_key for record in records if record.verified_at and record.verified_at > limit]
    if future:
        raise ValueError(f"checked_atが未来の日時になっている: {', '.join(future)}")
    return records
