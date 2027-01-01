from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Any

from pydantic import ValidationError

from tsukuba_pipeline.adapters.base import (
    EVENT_PICKS_SLUG,
    Adapter,
    BloomReports,
    ExtractContext,
    PermanentExtractError,
    standing,
)
from tsukuba_pipeline.adapters.events import japan_today
from tsukuba_pipeline.address_points import AddressPoints
from tsukuba_pipeline.db import ExistingEntity, LastRead, MissingCategoryError, Repository, utcnow
from tsukuba_pipeline.dedupe import (
    PLACE_DISTANCE_METERS,
    SIMILARITY_THRESHOLD,
    is_same_event,
    is_same_room,
    match_venue,
    name_similarity,
    names_several_venues,
    place_duplicate,
)
from tsukuba_pipeline.event_categories import classify_event, for_children
from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.municipalities import held_in
from tsukuba_pipeline.reconcile import (
    Change,
    compare,
    fee_to_fill,
    needs_human,
    origin_label,
    plan_update,
    rejected_summary_reasons,
    review_reasons_for_new,
    snapshot,
    takes_over_filled_fee,
    venue_unread,
    withhold,
)
from tsukuba_pipeline.records import BloomRecord, EventRecord, Occurrence, PlaceRecord, Record
from tsukuba_pipeline.storage import RawStore, content_hash, storage_path

STALE_AFTER_MISSES = 2
CALLED_OFF = ("cancelled", "postponed")
ON_THE_SITE = ("published", "stale")
TOLERATED_ERRORS = 0.1


@dataclass
class RunSummary:
    source: str
    fetched: int = 0
    changed: int = 0
    records: int = 0
    created: int = 0
    updated: int = 0
    unchanged: int = 0
    errors: int = 0
    messages: list[str] = field(default_factory=list)

    @property
    def status(self) -> str:
        if self.errors == 0:
            return "succeeded"
        return "partial" if self.records or self.fetched else "failed"

    @property
    def needs_attention(self) -> bool:
        read = max(self.fetched, self.records)
        return self.errors >= max(read, 1) or self.errors > max(read * TOLERATED_ERRORS, 1)


@dataclass
class Runner:
    repo: Repository
    fetcher: PoliteFetcher
    store: RawStore
    today: Callable[[], date] = japan_today
    now: Callable[[], datetime] = utcnow
    force: bool = False

    def run(self, adapter: Adapter) -> RunSummary:
        spec = adapter.spec
        summary = RunSummary(source=spec.slug)
        source_id = self.repo.upsert_source(spec)
        if not self.repo.source_enabled(source_id):
            summary.messages.append("source is disabled")
            return summary
        job_id, _ = self.repo.start_job(source_id)
        started_at = self.now()
        self.repo.commit()
        if hasattr(adapter, "with_known_pages"):
            adapter = adapter.with_known_pages(self.repo.open_event_pages(source_id, started_at))
        try:
            documents = adapter.fetch(self.fetcher)
        except Exception as error:
            summary.errors += 1
            self.repo.record_error(job_id, source_id, "fetch", repr(error))
            documents = []
        for failure in getattr(documents, "failures", []):
            summary.errors += 1
            self.repo.record_error(job_id, source_id, "fetch", failure.message, detail={"url": failure.url})
        summary.fetched = len(documents)
        skipped = []
        for document in documents:
            skipped_id = self._process_document(adapter, document, source_id, job_id, summary)
            if skipped_id:
                skipped.append(skipped_id)
            self.repo.commit()
        if skipped:
            self._check_skipped(spec.slug, source_id, job_id, skipped, summary)
            self.repo.commit()
        self.repo.restore_found_again(source_id, started_at, STALE_AFTER_MISSES, self.now())
        if summary.fetched and not summary.errors:
            self._mark_missing(source_id, started_at)
        self.repo.finish_job(
            job_id,
            summary.status,
            {
                "fetched": summary.fetched,
                "changed": summary.changed,
                "records": summary.records,
                "errors": summary.errors,
            },
            "; ".join(summary.messages) or None,
        )
        self.repo.commit()
        return summary

    def _process_document(
        self, adapter: Adapter, document: FetchResult, source_id: str, job_id: str, summary: RunSummary
    ) -> str | None:
        spec = adapter.spec
        fetched_at = self.now()
        digest = content_hash(document.body)
        previous = self.repo.last_document(source_id, document.url)
        changed = previous is None or previous["retry"] or previous["content_hash"] != digest
        if previous is not None and previous["content_hash"] == digest:
            path = previous["storage_path"]
        else:
            path = storage_path(spec.slug, fetched_at, digest, document.content_type)
            try:
                self.store.put(path, document.body, document.content_type)
            except Exception as error:
                summary.errors += 1
                self.repo.record_error(job_id, source_id, "store", repr(error))
                return None
        document_id = self.repo.insert_document(
            source_id, job_id, document.url, document.status, document.content_type, digest, path, changed, fetched_at
        )
        if not changed and not self.force:
            assert previous is not None
            self.repo.carry_seen(source_id, str(previous["id"]), document_id, self.now())
            return document_id
        summary.changed += 1
        try:
            records = adapter.extract(document, ExtractContext(today=self.today()))
        except ValidationError as error:
            summary.errors += 1
            self.repo.record_error(
                job_id,
                source_id,
                "validate",
                "record failed schema validation",
                document_id,
                {"errors": error.errors(include_url=False, include_context=False)},
            )
            return None
        except Exception as error:
            summary.errors += 1
            retry = not isinstance(error, PermanentExtractError)
            self.repo.record_error(job_id, source_id, "extract", repr(error), document_id, {"retry": retry})
            return None
        for record in records:
            summary.records += 1
            try:
                with self.repo.conn.transaction():
                    if isinstance(record, BloomRecord):
                        outcome = self.repo.save_bloom_report(record, source_id, document_id)
                        setattr(summary, outcome, getattr(summary, outcome) + 1)
                        continue
                    self.apply_record(
                        record,
                        source_id,
                        document_id,
                        job_id,
                        spec.open_data,
                        getattr(adapter, "method", "rule"),
                        summary,
                        model=getattr(adapter, "model_name", None),
                        prompt_version=getattr(adapter, "prompt_version", None),
                        rank=standing([spec.slug]),
                    )
            except Exception as error:
                summary.errors += 1
                retry = isinstance(record, BloomRecord) or isinstance(error, MissingCategoryError)
                detail = {"external_key": record.external_key, "retry": retry}
                self.repo.record_error(job_id, source_id, "reconcile", repr(error), document_id, detail)
        if isinstance(records, BloomReports):
            self.repo.withdraw_bloom_reports(source_id, records, records.since)
        return None

    def _check_skipped(
        self, slug: str, source_id: str, job_id: str, document_ids: list[str], summary: RunSummary
    ) -> None:
        try:
            with self.repo.conn.transaction():
                reads = self.repo.last_reads(source_id, document_ids)
                fetched = {read.entity.id for read in reads}
                unchecked = {read.entity.id for read in reads if not self._still_agrees(read, standing([slug]))}
                self.repo.touch_skipped(sorted(fetched), sorted(fetched - unchecked), self.now())
        except Exception as error:
            summary.errors += 1
            self.repo.record_error(job_id, source_id, "reconcile", repr(error))

    def _still_agrees(self, read: LastRead, rank: int) -> bool:
        entity = read.entity
        if read.output is None or entity.status not in ON_THE_SITE or rank < standing(read.source_slugs):
            return False
        try:
            record = (EventRecord if entity.kind == "event" else PlaceRecord).model_validate(read.output)
        except ValidationError:
            return False
        if record.verified_at is not None:
            return False
        found = compare(record, entity.snapshot, entity.field_origins, self.today())
        return found.plan.unchanged and found.checked

    def apply_record(
        self,
        record: Record,
        source_id: str,
        document_id: str,
        job_id: str,
        open_data: bool,
        method: str,
        summary: RunSummary,
        model: str | None = None,
        prompt_version: str | None = None,
        rank: int = 0,
    ) -> str:
        now = self.now()
        checked_at = record.verified_at
        origin = origin_label(method, open_data)

        def extracted() -> str:
            return self.repo.insert_extraction(
                document_id,
                job_id,
                method,
                record,
                record.model_dump(mode="json"),
                record.external_key,
                True,
                [],
                model=model,
                prompt_version=prompt_version,
            )

        existing = self.repo.find_by_source(source_id, record.external_key)
        if existing is None and isinstance(record, EventRecord):
            same, their_rank = self._same_event(record, rank)
            if same and rank > their_rank and record.event_status not in CALLED_OFF:
                current = self.repo.load_snapshot(same, "event")
                fee = fee_to_fill(record, source_id, current, self.repo.field_origins(same), self.today())
                if fee:
                    self._fill_fee(same, fee, current, origin, extracted(), source_id, record.external_key)
                    summary.updated += 1
                else:
                    summary.unchanged += 1
                return same
            if same:
                self.repo.add_entity_source(same, source_id, record.external_key, record.source_url, document_id, now)
                existing = self.repo.find_by_source(source_id, record.external_key)
        extraction_id = extracted()
        if existing is None:
            reasons = review_reasons_for_new(record, open_data or False)
            if method == "ai" and "new" not in reasons:
                reasons.append("new")
            status = "pending_review" if needs_human(reasons) else "published"
            verification = {"open_data": "open_data", "rule": "rule_extracted", "ai": "ai_extracted"}[origin]
            entity_id = self.repo.create_entity(
                record, source_id, document_id, extraction_id, status, verification, origin, now, checked_at
            )
            created = snapshot(record)
            self.repo.add_revision(
                entity_id,
                origin,
                "created",
                [_change(name, None, value) for name, value in created.items() if value not in (None, [], {})],
                extraction_id,
            )
            for reason in reasons:
                detail = {"missing": record.missing_required()} if reason == "missing_required" else {}
                if reason == "evidence_mismatch" and rejected_summary_reasons(record.flags):
                    detail = {"fields": ["summary"], "summary_rejected": rejected_summary_reasons(record.flags)}
                self.repo.open_review(entity_id, reason, extraction_id, detail)
            self._find_duplicates(entity_id, record)
            self._link_venue(entity_id, record)
            summary.created += 1
            return entity_id
        called_off_elsewhere = False
        if isinstance(record, EventRecord):
            slugs = self.repo.entity_source_slugs(existing.id)
            if rank < standing(slugs):
                fee = {}
                if EVENT_PICKS_SLUG not in slugs:
                    fee = fee_to_fill(record, source_id, existing.snapshot, existing.field_origins, self.today())
                if fee:
                    self._fill_fee(
                        existing.id, fee, existing.snapshot, origin, extraction_id, source_id, record.external_key
                    )
                self._follow_status(existing, record, origin, extraction_id, summary, filled=bool(fee))
                self.repo.mark_seen(source_id, record.external_key, document_id, now)
                return existing.id
            called_off_elsewhere = (
                rank > 0
                and record.event_status not in CALLED_OFF
                and existing.snapshot["event_status"] in CALLED_OFF
                and self.repo.called_off_by_another_source(existing.id, source_id)
            )
            if called_off_elsewhere:
                record = record.model_copy(update={"event_status": existing.snapshot["event_status"]})
        found = compare(record, existing.snapshot, existing.field_origins, self.today())
        plan, rejected, unverified = found.plan, found.rejected, found.unverified
        corrected = [change.field for change in plan.human_conflicts if change.field in ("venue_name", "address")]
        unread = ["venue_name"] if venue_unread(record) else []
        kept = {name: existing.snapshot[name] for name in [*unverified, *unread, *corrected] if name != "occurrences"}
        record = record.model_copy(update=kept)
        if isinstance(record, EventRecord) and record.source_city_slug and kept:
            city, _ = held_in(record.source_city_slug, record.address, record.venue_name)
            record = record.model_copy(update={"city_slug": city})
            withhold(plan, {"city_slug"})
            moved = plan_update(existing.snapshot, {"city_slug": city}, existing.field_origins)
            plan.updates |= moved.updates
            plan.changes += moved.changes
            plan.human_conflicts += moved.human_conflicts
        if record.category_slug and record.category_slug == existing.snapshot["category_slug"]:
            existing.field_origins.update(self.repo.confirm_category(existing.id, origin, extraction_id))
        if takes_over_filled_fee(record, existing.field_origins):
            existing.field_origins.update(self.repo.own_fee(existing.id, origin, extraction_id))
        public = existing.status in ON_THE_SITE
        verified = public and found.checked and not called_off_elsewhere
        if plan.unchanged:
            self.repo.touch_fetched(existing.id, verified=verified, now=now, verified_at=checked_at)
            summary.unchanged += 1
        else:
            if plan.updates:
                self.repo.update_entity(
                    existing.id,
                    record,
                    plan.updates,
                    existing.field_origins,
                    origin,
                    extraction_id,
                    verified=verified,
                    now=now,
                    verified_at=checked_at,
                )
                self.repo.add_revision(existing.id, origin, "source changed", plan.changes, extraction_id)
            else:
                self.repo.touch_fetched(existing.id, verified=False, now=now)
            if plan.important and public:
                self.repo.open_review(
                    existing.id,
                    "important_change",
                    extraction_id,
                    {
                        "fields": [c.field for c in plan.changes + plan.human_conflicts],
                        "human_conflicts": [c.field for c in plan.human_conflicts],
                    },
                )
            summary.updated += 1
        if rejected:
            self.repo.open_review(
                existing.id, "evidence_mismatch", extraction_id, {"fields": ["summary"], "summary_rejected": rejected}
            )
        if unverified:
            self.repo.open_review(existing.id, "evidence_mismatch", extraction_id, {"fields": unverified})
        if isinstance(record, EventRecord):
            if "venue_name" in plan.updates:
                self.repo.unlink_event_place(existing.id)
            self._link_venue(existing.id, record)
        self.repo.mark_seen(source_id, record.external_key, document_id, now)
        return existing.id

    def _same_event(self, record: EventRecord, rank: int) -> tuple[str | None, int]:
        for other in self.repo.public_events_on_the_same_day(record):
            their_rank = standing(other["sources"])
            if their_rank == rank:
                continue
            same_page = record.official_url is not None and record.official_url == other["official_url"]
            named_alike = is_same_event(record.name, other["name"], record.venue_name, other["venue_name"], same_page)
            if not named_alike and not is_same_room(record.venue_name, other["venue_name"]):
                continue
            theirs = [Occurrence(**o) for o in self.repo.load_snapshot(str(other["id"]), "event")["occurrences"]]
            matches = _covers if named_alike else _starts_together
            if all(any(matches(kept, session) for kept in theirs) for session in record.occurrences):
                return str(other["id"]), their_rank
        return None, 0

    def _fill_fee(
        self,
        entity_id: str,
        fee: Mapping[str, Any],
        current: Mapping[str, Any],
        origin: str,
        extraction_id: str,
        source_id: str,
        external_key: str,
    ) -> None:
        self.repo.fill_fee(entity_id, fee, origin, extraction_id, source_id, external_key)
        changes = [_change(name, current[name], value) for name, value in fee.items() if value != current[name]]
        self.repo.add_revision(entity_id, origin, "source changed", changes, extraction_id)
        self.repo.open_review(
            entity_id, "important_change", extraction_id, {"fields": [change.field for change in changes]}
        )

    def _follow_status(
        self,
        existing: ExistingEntity,
        record: EventRecord,
        origin: str,
        extraction_id: str,
        summary: RunSummary,
        filled: bool = False,
    ) -> None:
        before = existing.snapshot["event_status"]
        by_human = (existing.field_origins.get("event_status") or {}).get("by") == "human"
        if record.event_status not in CALLED_OFF or record.event_status == before or by_human:
            self.repo.touch_fetched(existing.id, verified=False, now=self.now())
            summary.updated += filled
            summary.unchanged += not filled
            return
        self.repo.set_event_status(existing.id, record.event_status, origin, extraction_id)
        change = Change("event_status", before, record.event_status)
        self.repo.add_revision(existing.id, origin, "source changed", [change], extraction_id)
        self.repo.open_review(existing.id, "important_change", extraction_id, {"fields": ["event_status"]})
        summary.updated += 1

    def _find_duplicates(self, entity_id: str, record: Record) -> None:
        address = record.address if isinstance(record, PlaceRecord) else None
        check_duplicates(self.repo, entity_id, record.kind, record.name, address)

    def _link_venue(self, entity_id: str, record: Record) -> None:
        if not isinstance(record, EventRecord):
            return
        place_id = match_venue(record.venue_name, self.repo.city_places(record.city_slug))
        if place_id:
            self.repo.link_event_place(entity_id, place_id)
        elif names_several_venues(record.venue_name):
            self.repo.unlink_event_place(entity_id)

    def _mark_missing(self, source_id: str, started_at: datetime) -> None:
        for row in self.repo.mark_missing(source_id, started_at, self.now()):
            if row["missed_count"] >= STALE_AFTER_MISSES:
                self.repo.mark_stale(str(row["entity_id"]), STALE_AFTER_MISSES)
        self.repo.commit()


def _covers(shown: Occurrence, session: Occurrence) -> bool:
    if None not in (shown.start_time, session.start_time) and shown.start_time != session.start_time:
        return False
    return shown.starts_on <= session.starts_on and session.ends_on <= shown.ends_on


def _starts_together(shown: Occurrence, session: Occurrence) -> bool:
    return session.start_time is not None and (shown.starts_on, shown.start_time) == (
        session.starts_on,
        session.start_time,
    )


def _change(name: str, before: object, after: object) -> Change:
    return Change(field=name, before=before, after=after)


def run_all(runner: Runner, adapters: Sequence[Adapter]) -> list[RunSummary]:
    return [runner.run(adapter) for adapter in adapters]


def check_duplicates(repo: Repository, entity_id: str, kind: str, name: str, address: str | None) -> int:
    added_count = 0
    for other in repo.duplicate_neighbours(entity_id, kind, PLACE_DISTANCE_METERS):
        score = name_similarity(name, other["name"])
        if kind == "event":
            matched = score >= SIMILARITY_THRESHOLD
        else:
            distance = other.get("distance")
            matched = place_duplicate(
                name, other["name"], float(distance) if distance is not None else None, (address, other.get("address"))
            )
        if not matched:
            continue
        evidence = {"names": [name, other["name"]], "kind": kind}
        if repo.add_duplicate_candidate(entity_id, str(other["id"]), score, evidence):
            added_count += 1
    return added_count


def scan_duplicates(repo: Repository, ids: list[str] | None = None) -> int:
    added = 0
    for target in repo.dedupe_targets(ids):
        added += check_duplicates(repo, str(target["id"]), target["kind"], target["name"], target["address"])
    repo.commit()
    return added


ENDED_EVENT_DAYS = timedelta(days=30)


def expire_events(repo: Repository, today: date, now: datetime) -> tuple[int, int]:
    shown_since = today - ENDED_EVENT_DAYS
    restored = repo.restore_rescheduled_events(shown_since, now)
    archived = repo.archive_ended_events(shown_since, now)
    repo.commit()
    return archived, restored


def link_venues(repo: Repository) -> int:
    places: dict[str | None, list[tuple[str, str]]] = {}
    changed = 0
    for event in repo.events_to_link():
        city = event["city_slug"]
        if city not in places:
            places[city] = repo.city_places(city)
        linked = str(event["place_id"]) if event["place_id"] else None
        still_named = match_venue(event["venue_name"], [place for place in places[city] if place[0] == linked])
        place_id = match_venue(event["venue_name"], places[city]) or still_named
        if place_id == linked:
            continue
        if linked:
            repo.unlink_event_place(str(event["id"]))
        if place_id:
            repo.link_event_place(str(event["id"]), place_id)
        changed += 1
    repo.commit()
    return changed


def locate_places(repo: Repository, points: AddressPoints) -> int:
    located = 0
    for place in repo.places_to_locate():
        found = points.locate(place["address"])
        point = (round(found[0], 6), round(found[1], 6)) if found else None
        current = None if place["latitude"] is None else (round(place["latitude"], 6), round(place["longitude"], 6))
        if point != current and (point or points.covers(place["address"])):
            repo.set_derived_location(place, point)
            located += 1
    repo.commit()
    return located


def classify_events(repo: Repository) -> int:
    classified = 0
    for event in repo.events_to_classify():
        slug = classify_event(event["name"], event["audiences"])
        reason = "classified by audience" if for_children(event["audiences"]) else "classified by name"
        unsupported = slug is None and event["slug"] == "kids"
        if (
            (slug or unsupported)
            and slug != event["slug"]
            and repo.set_event_category(str(event["id"]), slug, event["slug"], reason)
        ):
            classified += 1
    repo.commit()
    return classified
