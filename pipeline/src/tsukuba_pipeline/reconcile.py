from collections.abc import Mapping, Sequence, Set
from dataclasses import dataclass, field
from datetime import date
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
NO_OPINION_WHEN_NONE = frozenset({"summary", "category_slug"})
IMPORTANT_FIELDS = frozenset(
    {"occurrences", "event_status", "venue_name", "address", "latitude", "longitude", "is_free", "fee_text"}
)


def comparable_fields(record: Record) -> tuple[str, ...]:
    if isinstance(record, EventRecord):
        return ENTITY_FIELDS + EVENT_FIELDS
    return ENTITY_FIELDS + PLACE_FIELDS


PAGE_READ = "page_read"
PAGE_UNREAD = "page_unread"
HOURS_UNREAD = "hours_unread"
PAGE_FIELDS = frozenset({"fee_text", "is_free", "audiences", "category_slug"})


def venue_unread(record: Record) -> bool:
    return PAGE_UNREAD in record.flags and isinstance(record, EventRecord) and record.venue_name is None


def stated(record: Record) -> dict[str, Any]:
    incoming = snapshot(record)
    if PAGE_UNREAD in record.flags:
        return {
            name: value
            for name, value in incoming.items()
            if name not in PAGE_FIELDS and not (name in ("official_url", "venue_name") and value is None)
        }
    return incoming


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


FEE_FIELDS = ("fee_text", "is_free")


def filled_fee_fields(origins: Mapping[str, Any]) -> frozenset[str]:
    holders = {name: origins.get(name) or {} for name in FEE_FIELDS}
    if not all(holder.get("filled_from") or holder.get("by") == "human" for holder in holders.values()):
        return frozenset()
    return frozenset(name for name, holder in holders.items() if holder.get("filled_from"))


def takes_over_filled_fee(record: Record, origins: Mapping[str, Any]) -> bool:
    said = stated(record)
    return (
        filled_fee_fields(origins) == frozenset(FEE_FIELDS)
        and any(said.get(name) is not None for name in FEE_FIELDS)
        and not mismatched_fields(record.flags).intersection(FEE_FIELDS)
    )


def plan_update(current: Mapping[str, Any], incoming: Mapping[str, Any], origins: Mapping[str, Any]) -> Plan:
    plan = Plan()
    says_no_fee = all(incoming.get(name) is None for name in FEE_FIELDS)
    keeps_filled = filled_fee_fields(origins) if says_no_fee else frozenset()
    for name, after in incoming.items():
        before = current.get(name)
        if before == after or (name in NO_OPINION_WHEN_NONE and after is None) or (name == "audiences" and after == []):
            continue
        if name in keeps_filled:
            continue
        change = Change(field=name, before=before, after=after)
        if (origins.get(name) or {}).get("by") == "human":
            plan.human_conflicts.append(change)
            continue
        plan.updates[name] = after
        plan.changes.append(change)
    return plan


def withdrawn(record: Record, current: Mapping[str, Any], origins: Mapping[str, Any]) -> list[Change]:
    if PAGE_READ not in record.flags:
        return []
    incoming = snapshot(record)
    return [
        Change(field=name, before=current[name], after=incoming[name])
        for name in ("audiences", "category_slug")
        if current.get(name) and not incoming[name] and _set_by_a_source(origins.get(name) or {})
    ]


def _set_by_a_source(origin: Mapping[str, Any]) -> bool:
    return origin.get("by") in ("rule", "open_data") and bool(origin.get("extraction_id"))


SUMMARY_REJECTED_PREFIX = "summary_rejected:"


def rejected_summary_reasons(flags: Sequence[str]) -> list[str]:
    return [flag.removeprefix(SUMMARY_REJECTED_PREFIX) for flag in flags if flag.startswith(SUMMARY_REJECTED_PREFIX)]


def withhold_rejected_summary(plan: Plan, flags: Sequence[str]) -> list[str]:
    reasons = rejected_summary_reasons(flags)
    if reasons:
        withhold(plan, {"summary"})
    return reasons


def withhold(plan: Plan, fields: Set[str]) -> None:
    plan.updates = {name: value for name, value in plan.updates.items() if name not in fields}
    plan.changes = [change for change in plan.changes if change.field not in fields]
    plan.human_conflicts = [change for change in plan.human_conflicts if change.field not in fields]


EVIDENCE_MISMATCH_PREFIX = "evidence_mismatch:"
CHECKED_TOGETHER = (("occurrences",), ("venue_name",), ("address",), ("fee_text", "is_free"), ("application_url",))


def mismatched_fields(flags: Sequence[str]) -> set[str]:
    return {
        flag.removeprefix(EVIDENCE_MISMATCH_PREFIX).split("[")[0]
        for flag in flags
        if flag.startswith(EVIDENCE_MISMATCH_PREFIX)
    }


def fee_to_fill(
    record: EventRecord, source_id: str, current: Mapping[str, Any], origins: Mapping[str, Any], today: date
) -> dict[str, Any]:
    said = stated(record)
    fee = {name: said[name] for name in FEE_FIELDS if name in said}
    shown = {name: current.get(name) for name in FEE_FIELDS}
    holders = [origins.get(name) or {} for name in FEE_FIELDS]
    ahead = [session for session in current.get("occurrences") or () if session["ends_on"] >= today.isoformat()]
    sessions = snapshot(record)["occurrences"]
    if (
        not fee
        or fee == shown
        or mismatched_fields(record.flags).intersection(FEE_FIELDS)
        or any(holder.get("by") == "human" for holder in holders)
        or not all(any(_same_session(shown_one, session) for session in sessions) for shown_one in ahead)
    ):
        return {}
    empty = all(value is None for value in shown.values())
    ours = all(
        (holder.get("filled_from"), holder.get("filled_key")) == (source_id, record.external_key) for holder in holders
    )
    return fee if empty or ours else {}


def _same_session(shown: Mapping[str, Any], session: Mapping[str, Any]) -> bool:
    same_days = (shown["starts_on"], shown["ends_on"]) == (session["starts_on"], session["ends_on"])
    times = (shown["start_time"], session["start_time"])
    return same_days and (None in times or times[0] == times[1])


def withhold_unverified_facts(plan: Plan, flags: Sequence[str]) -> list[str]:
    rejected = mismatched_fields(flags)
    changed = {change.field: change.after for change in plan.changes + plan.human_conflicts}
    withheld = [
        name
        for group in CHECKED_TOGETHER
        if rejected.intersection(group) and all(changed.get(name) in (None, []) for name in group)
        for name in group
        if name in changed
    ]
    withhold(plan, set(withheld))
    return withheld


NOT_SHOWN = frozenset({"organizer_name"})


@dataclass(frozen=True)
class Comparison:
    plan: Plan
    rejected: list[str]
    unverified: list[str]
    unread: bool
    outlived: list[str]

    @property
    def checked(self) -> bool:
        return not (self.plan.human_conflicts or self.rejected or self.unverified or self.unread or self.outlived)


def _shows_what_the_page_said(record: Record, current: Mapping[str, Any], origins: Mapping[str, Any]) -> bool:
    if PAGE_UNREAD not in record.flags:
        return False
    incoming = snapshot(record)
    not_stated = {name for name in ("official_url", "venue_name") if incoming.get(name) is None}
    named_only = {"category_slug"} if not (origins.get("category_slug") or {}).get("extraction_id") else set()
    from_elsewhere = named_only | filled_fee_fields(origins)
    return any(current.get(name) not in (None, []) for name in (PAGE_FIELDS | not_stated) - from_elsewhere)


def _without_the_hours_of(record: Record, current: Mapping[str, Any], today: date) -> bool:
    def ahead(sessions: Sequence[Mapping[str, Any]] | None) -> list[Mapping[str, Any]]:
        return [session for session in sessions or () if session["ends_on"] >= today.isoformat()]

    def days(sessions: Sequence[Mapping[str, Any]]) -> set[tuple[Any, Any]]:
        return {(session["starts_on"], session["ends_on"]) for session in sessions}

    ours, theirs = ahead(current.get("occurrences")), ahead(snapshot(record).get("occurrences"))
    lost = any(session["start_time"] for session in ours) and not any(session["start_time"] for session in theirs)
    return HOURS_UNREAD in record.flags and lost and days(ours) == days(theirs)


def compare(record: Record, current: Mapping[str, Any], origins: Mapping[str, Any], today: date) -> Comparison:
    plan = plan_update(current, stated(record), origins)
    for change in withdrawn(record, current, origins):
        plan.updates[change.field] = change.after
        plan.changes.append(change)
    hours_unread = _without_the_hours_of(record, current, today)
    if hours_unread:
        withhold(plan, {"occurrences"})
    incoming = snapshot(record)
    return Comparison(
        plan=plan,
        rejected=withhold_rejected_summary(plan, record.flags),
        unverified=withhold_unverified_facts(plan, record.flags),
        unread=hours_unread
        or bool(mismatched_fields(record.flags) - NOT_SHOWN)
        or _shows_what_the_page_said(record, current, origins),
        outlived=[
            name
            for name in ("summary", "category_slug", "audiences")
            if current.get(name)
            and not incoming.get(name)
            and name not in plan.updates
            and (origins.get(name) or {}).get("extraction_id")
        ],
    )


AUTO_APPROVED_REASONS = frozenset({"new", "stale", "evidence_mismatch", "important_change"})


def needs_human(reasons: Sequence[str]) -> bool:
    return any(reason not in AUTO_APPROVED_REASONS for reason in reasons)


def review_reasons_for_new(record: Record, open_data: bool) -> list[str]:
    reasons: list[str] = []
    if record.missing_required():
        reasons.append("missing_required")
    if any(flag.startswith(EVIDENCE_MISMATCH_PREFIX) for flag in record.flags):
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
