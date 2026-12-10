from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

from tsukuba_pipeline.records import EventRecord, PlaceRecord, Record

ENTITY_FIELDS = ("name", "summary", "city_slug", "category_slug")
PLACE_FIELDS = (
    "address",
    "latitude",
    "longitude",
    "hours_text",
    "closed_days_text",
    "is_free",
    "fee_text",
    "reservation_text",
    "conditions_text",
    "access_text",
    "official_url",
    "amenities",
)
EVENT_FIELDS = (
    "occurrences",
    "event_status",
    "venue_name",
    "address",
    "latitude",
    "longitude",
    "is_free",
    "fee_text",
    "audiences",
    "official_url",
    "application_url",
)
IMPORTANT_FIELDS = frozenset(
    {"occurrences", "event_status", "venue_name", "address", "latitude", "longitude", "is_free", "fee_text"}
)


def comparable_fields(record: Record) -> tuple[str, ...]:
    if isinstance(record, EventRecord):
        return ENTITY_FIELDS + EVENT_FIELDS
    return ENTITY_FIELDS + PLACE_FIELDS


def snapshot(record: Record) -> dict[str, Any]:
    data = record.model_dump(mode="json")
    return {name: data.get(name) for name in comparable_fields(record)}


@dataclass(frozen=True)
class Change:
    field: str
    before: Any
    after: Any


@dataclass
class Plan:
    updates: dict[str, Any] = field(default_factory=dict)
    changes: list[Change] = field(default_factory=list)
    human_conflicts: list[Change] = field(default_factory=list)

    @property
    def unchanged(self) -> bool:
        return not self.changes and not self.human_conflicts

    @property
    def important(self) -> bool:
        return any(change.field in IMPORTANT_FIELDS for change in self.changes) or bool(self.human_conflicts)


def plan_update(current: Mapping[str, Any], incoming: Mapping[str, Any], origins: Mapping[str, Any]) -> Plan:
    plan = Plan()
    for name, after in incoming.items():
        before = current.get(name)
        if before == after or (name == "summary" and after is None) or (name == "audiences" and after == []):
            continue
        change = Change(field=name, before=before, after=after)
        if (origins.get(name) or {}).get("by") == "human":
            plan.human_conflicts.append(change)
            continue
        plan.updates[name] = after
        plan.changes.append(change)
    return plan


def review_reasons_for_new(record: Record, open_data: bool) -> list[str]:
    reasons: list[str] = []
    if record.missing_required():
        reasons.append("missing_required")
    if any(flag.startswith("evidence_mismatch:") for flag in record.flags):
        reasons.append("evidence_mismatch")
    if not open_data:
        reasons.append("new")
    return reasons


def origin_label(method: str, open_data: bool) -> str:
    if method == "ai":
        return "ai"
    return "open_data" if open_data else "rule"


def is_place(record: Record) -> bool:
    return isinstance(record, PlaceRecord)
