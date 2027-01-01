from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from typing import Any, Literal
from zoneinfo import ZoneInfo

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from tsukuba_pipeline.adapters.base import KEEPS_ITS_OWN_FACTS, SourceSpec
from tsukuba_pipeline.reconcile import AUTO_APPROVED_REASONS, FEE_FIELDS, Change
from tsukuba_pipeline.records import BloomRecord, EventRecord, Occurrence, PlaceRecord, Record

JST = ZoneInfo("Asia/Tokyo")

EVENT_ENDED_REASON = "event ended"
EVENT_RESCHEDULED_REASON = "event has new dates"
FOUND_AGAIN_REASON = "found in source again"
POINT = "extensions.st_setsrid(extensions.st_makepoint(%s, %s), 4326)::extensions.geography"
DERIVED_LOCATION = {"by": "rule", "matched": "address"}
PLACE_COLUMNS = (
    "address",
    "hours_text",
    "closed_days_text",
    "is_free",
    "fee_text",
    "reservation_text",
    "conditions_text",
    "access_text",
    "official_url",
)
EVENT_COLUMNS = (
    "event_status",
    "venue_name",
    "address",
    "is_free",
    "fee_text",
    "audiences",
    "official_url",
    "application_url",
)


@dataclass(frozen=True)
class ExistingEntity:
    id: str
    kind: str
    status: str
    field_origins: dict[str, Any]
    snapshot: dict[str, Any]


@dataclass(frozen=True)
class LastRead:
    entity: ExistingEntity
    source_slugs: list[str]
    output: dict[str, Any] | None


def connect(database_url: str) -> psycopg.Connection:
    return psycopg.connect(database_url, row_factory=dict_row)


def _existing(row: dict[str, Any], snapshot: dict[str, Any]) -> ExistingEntity:
    origins = row["field_origins"] or {}
    if (row["kind"] == "event" and "latitude" not in origins) or origins.get("latitude") == DERIVED_LOCATION:
        snapshot = snapshot | {"latitude": None, "longitude": None}
    return ExistingEntity(
        id=str(row["id"]), kind=row["kind"], status=row["status"], field_origins=origins, snapshot=snapshot
    )


def _time_text(value: time | None) -> str | None:
    return value.isoformat() if value else None


def last_day(o: Occurrence) -> date:
    overnight = o.starts_on == o.ends_on and o.start_time and o.end_time and o.end_time < o.start_time
    return o.ends_on + timedelta(days=1) if overnight else o.ends_on


def event_bounds(occurrences: list[Occurrence]) -> tuple[datetime | None, datetime | None, bool]:
    if not occurrences:
        return None, None, False
    first = min(occurrences, key=lambda o: (o.starts_on, o.start_time or time.min))
    last = max(occurrences, key=lambda o: (last_day(o), o.end_time or time.max))
    all_day = first.start_time is None
    starts_at = datetime.combine(first.starts_on, first.start_time or time.min, JST)
    ends_at = datetime.combine(last_day(last), last.end_time or time(23, 59), JST)
    return starts_at, ends_at, all_day


class MissingCategoryError(LookupError):
    pass


class Repository:
    def __init__(self, conn: psycopg.Connection) -> None:
        self.conn = conn
        self._cities: dict[str, str] | None = None
        self._categories: dict[tuple[str, str], str] | None = None

    def commit(self) -> None:
        self.conn.commit()

    def _one(self, sql: str, params: Iterable[Any] = ()) -> dict[str, Any] | None:
        with self.conn.cursor() as cur:
            cur.execute(sql, tuple(params))
            return cur.fetchone()

    def _all(self, sql: str, params: Iterable[Any] = ()) -> list[dict[str, Any]]:
        with self.conn.cursor() as cur:
            cur.execute(sql, tuple(params))
            return cur.fetchall()

    def _exec(self, sql: str, params: Iterable[Any] = ()) -> None:
        with self.conn.cursor() as cur:
            cur.execute(sql, tuple(params))

    def city_id(self, slug: str | None) -> str | None:
        if self._cities is None:
            self._cities = {row["slug"]: str(row["id"]) for row in self._all("select id, slug from public.cities")}
        return self._cities.get(slug) if slug else None

    def category_id(self, kind: str, slug: str | None) -> str | None:
        if self._categories is None:
            rows = self._all("select id, kind::text as kind, slug from public.categories")
            self._categories = {(row["kind"], row["slug"]): str(row["id"]) for row in rows}
        if not slug:
            return None
        if (kind, slug) not in self._categories:
            raise MissingCategoryError(f"カテゴリがDBにない（マイグレーションを先に出す）: {kind}/{slug}")
        return self._categories[(kind, slug)]

    def upsert_source(self, spec: SourceSpec) -> str:
        allowed = spec.commercial_use == "allowed" and not spec.permission_required
        row = self._one(
            """
            insert into public.sources
              (slug, name, url, fetch_method, license, attribution, commercial_use, permission_required,
               fetch_interval, enabled, notes)
            values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            on conflict (slug) do update set
              name = excluded.name, url = excluded.url, fetch_method = excluded.fetch_method,
              license = excluded.license, attribution = excluded.attribution,
              commercial_use = excluded.commercial_use, permission_required = excluded.permission_required,
              fetch_interval = excluded.fetch_interval, notes = excluded.notes,
              enabled = public.sources.enabled and excluded.commercial_use = 'allowed'
                and not excluded.permission_required
            returning id
            """,
            (
                spec.slug,
                spec.name,
                spec.url,
                spec.fetch_method,
                spec.license,
                spec.attribution,
                spec.commercial_use,
                spec.permission_required,
                spec.fetch_interval,
                allowed,
                spec.notes,
            ),
        )
        assert row is not None
        return str(row["id"])

    def source_enabled(self, source_id: str) -> bool:
        row = self._one("select enabled from public.sources where id = %s", (source_id,))
        return bool(row and row["enabled"])

    def start_job(self, source_id: str) -> tuple[str, datetime]:
        row = self._one(
            "insert into public.ingestion_jobs (source_id) values (%s) returning id, started_at", (source_id,)
        )
        assert row is not None
        return str(row["id"]), row["started_at"]

    def finish_job(self, job_id: str, status: str, counts: dict[str, int], message: str | None) -> None:
        self._exec(
            """
            update public.ingestion_jobs set status = %s, finished_at = now(), documents_fetched = %s,
              documents_changed = %s, records_extracted = %s, error_count = %s, message = %s
            where id = %s
            """,
            (
                status,
                counts.get("fetched", 0),
                counts.get("changed", 0),
                counts.get("records", 0),
                counts.get("errors", 0),
                message,
                job_id,
            ),
        )

    def record_error(
        self,
        job_id: str,
        source_id: str,
        stage: str,
        message: str,
        document_id: str | None = None,
        detail: dict[str, Any] | None = None,
    ) -> None:
        self._exec(
            """
            insert into public.job_errors (job_id, source_id, document_id, stage, message, detail)
            values (%s, %s, %s, %s, %s, %s)
            """,
            (job_id, source_id, document_id, stage, message[:2000], Jsonb(detail or {})),
        )

    def last_document(self, source_id: str, url: str) -> dict[str, Any] | None:
        return self._one(
            """
            select d.id, d.content_hash, d.storage_path,
              exists (
                select 1 from public.job_errors e
                where e.document_id = d.id and e.detail @> '{"retry": true}'::jsonb
              ) as retry
            from public.source_documents d
            where d.source_id = %s and d.url = %s
            order by d.fetched_at desc limit 1
            """,
            (source_id, url),
        )

    def insert_document(
        self,
        source_id: str,
        job_id: str,
        url: str,
        status: int,
        content_type: str | None,
        content_hash: str,
        storage_path: str,
        changed: bool,
        fetched_at: datetime,
    ) -> str:
        row = self._one(
            """
            insert into public.source_documents
              (source_id, job_id, url, http_status, content_type, content_hash, storage_path, changed,
               fetched_at)
            values (%s, %s, %s, %s, %s, %s, %s, %s, %s) returning id
            """,
            (source_id, job_id, url, status, content_type, content_hash, storage_path, changed, fetched_at),
        )
        assert row is not None
        return str(row["id"])

    def save_bloom_report(
        self, report: BloomRecord, source_id: str, document_id: str
    ) -> Literal["created", "updated", "unchanged"]:
        row = self._one(
            """
            insert into public.bloom_reports as known
              (guide, spot, variety, observed_on, stage, words, source_id, source_url, document_id)
            values (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            on conflict (guide, spot, variety, observed_on, source_id) do update set
              stage = excluded.stage, words = excluded.words, source_url = excluded.source_url,
              document_id = excluded.document_id, withdrawn_at = null
            where (known.stage, known.words, known.source_url, known.withdrawn_at)
              is distinct from (excluded.stage, excluded.words, excluded.source_url, null)
            returning (xmax = 0) as created
            """,
            (
                report.guide,
                report.spot,
                report.variety,
                report.observed_on,
                report.stage,
                report.words,
                source_id,
                report.source_url,
                document_id,
            ),
        )
        if row is None:
            return "unchanged"
        return "created" if row["created"] else "updated"

    def withdraw_bloom_reports(self, source_id: str, reports: Iterable[BloomRecord], since: date) -> None:
        self._exec(
            """
            update public.bloom_reports set withdrawn_at = now()
            where source_id = %s and observed_on >= %s and withdrawn_at is null
              and concat_ws('/', guide, spot, coalesce(variety, ''), observed_on::text) <> all(%s)
            """,
            (source_id, since, [report.external_key for report in reports]),
        )

    def open_event_pages(self, source_id: str, now: datetime) -> list[str]:
        rows = self._all(
            """
            select distinct s.source_url from public.entity_sources s
            join public.entities e on e.id = s.entity_id
            join public.events ev on ev.entity_id = e.id
            where s.source_id = %s and e.status in ('published', 'stale')
              and ev.ends_at >= %s
            order by s.source_url
            """,
            (source_id, now),
        )
        return [row["source_url"] for row in rows]

    def carry_seen(self, source_id: str, previous_document_id: str, document_id: str, now: datetime) -> int:
        with self.conn.cursor() as cur:
            cur.execute(
                """
                update public.entity_sources
                set last_seen_at = %s, last_document_id = %s, missed_count = 0, missing_since = null
                where source_id = %s and last_document_id = %s
                """,
                (now, document_id, source_id, previous_document_id),
            )
            return cur.rowcount

    def insert_extraction(
        self,
        document_id: str,
        job_id: str,
        method: str,
        record: Record | None,
        raw_output: dict[str, Any],
        external_key: str,
        valid: bool,
        errors: list[Any],
        model: str | None = None,
        prompt_version: str | None = None,
    ) -> str:
        row = self._one(
            """
            insert into public.extractions
              (document_id, job_id, method, model, prompt_version, external_key, output, evidence, valid,
               validation_errors)
            values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s) returning id
            """,
            (
                document_id,
                job_id,
                method,
                model,
                prompt_version,
                external_key,
                Jsonb(raw_output),
                Jsonb(record.evidence if record else {}),
                valid,
                Jsonb(errors),
            ),
        )
        assert row is not None
        return str(row["id"])

    def find_by_source(self, source_id: str, external_key: str) -> ExistingEntity | None:
        row = self._one(
            """
            select e.id, e.kind::text as kind, e.status::text as status, e.field_origins
            from public.entity_sources s join public.entities e on e.id = s.entity_id
            where s.source_id = %s and s.external_key = %s
            """,
            (source_id, external_key),
        )
        if row is None:
            return None
        return _existing(row, self.load_snapshot(str(row["id"]), row["kind"]))

    def last_reads(self, source_id: str, document_ids: list[str]) -> list[LastRead]:
        rows = self._all(
            """
            with skipped as (
              select s.entity_id, s.external_key, d.url
              from public.entity_sources s join public.source_documents d on d.id = s.last_document_id
              where s.source_id = %s and s.last_document_id = any(%s::uuid[])
            ),
            reads as (
              select distinct on (d.url, x.external_key) d.url, x.external_key, x.output
              from public.source_documents d join public.extractions x on x.document_id = d.id
              where d.source_id = %s and d.url in (select url from skipped) and x.valid
              order by d.url, x.external_key, d.fetched_at desc, x.created_at desc
            )
            select e.id, e.kind::text as kind, e.status::text as status, e.field_origins, reads.output,
              array(
                select src.slug from public.entity_sources s join public.sources src on src.id = s.source_id
                where s.entity_id = e.id
              ) as source_slugs
            from skipped join public.entities e on e.id = skipped.entity_id
            left join reads on reads.url = skipped.url and reads.external_key = skipped.external_key
            """,
            (source_id, document_ids, source_id),
        )
        snapshots: dict[str, dict[str, Any]] = {}
        for kind in {row["kind"] for row in rows}:
            snapshots |= self.load_snapshots([str(row["id"]) for row in rows if row["kind"] == kind], kind)
        return [
            LastRead(_existing(row, snapshots[str(row["id"])]), row["source_slugs"], row["output"]) for row in rows
        ]

    def public_events_on_the_same_day(self, record: EventRecord) -> list[dict[str, Any]]:
        return self._all(
            """
            select e.id, e.name, ev.venue_name, ev.official_url,
              array(
                select src.slug from public.entity_sources s join public.sources src on src.id = s.source_id
                where s.entity_id = e.id
              ) as sources
            from public.events ev join public.entities e on e.id = ev.entity_id
            where e.status in ('published', 'stale') and e.city_id is not distinct from %s
              and exists (
                select 1 from public.event_occurrences o where o.event_id = e.id and o.starts_on = any(%s)
              )
            order by e.created_at, e.id
            """,
            (self.city_id(record.city_slug), [o.starts_on for o in record.occurrences]),
        )

    def entity_source_slugs(self, entity_id: str) -> list[str]:
        rows = self._all(
            """
            select src.slug from public.entity_sources s join public.sources src on src.id = s.source_id
            where s.entity_id = %s
            """,
            (entity_id,),
        )
        return [row["slug"] for row in rows]

    def called_off_by_another_source(self, entity_id: str, source_id: str) -> bool:
        row = self._one(
            """
            select exists (
              select 1 from public.entity_sources s
              join public.source_documents seen on seen.id = s.last_document_id
              join lateral (
                select x.output ->> 'event_status' as status
                from public.source_documents d join public.extractions x on x.document_id = d.id
                where d.source_id = s.source_id and d.url = seen.url and x.external_key = s.external_key and x.valid
                order by d.fetched_at desc, x.created_at desc limit 1
              ) latest on true
              where s.entity_id = %s and s.source_id <> %s and s.missed_count = 0
                and latest.status in ('cancelled', 'postponed')
            ) as called_off
            """,
            (entity_id, source_id),
        )
        return bool(row and row["called_off"])

    def set_event_status(self, entity_id: str, status: str, origin: str, extraction_id: str) -> None:
        self._exec("update public.events set event_status = %s where entity_id = %s", (status, entity_id))
        self._exec(
            "update public.entities set field_origins = field_origins || %s where id = %s",
            (Jsonb({"event_status": {"by": origin, "extraction_id": extraction_id}}), entity_id),
        )

    def field_origins(self, entity_id: str) -> dict[str, Any]:
        row = self._one("select field_origins from public.entities where id = %s", (entity_id,))
        return dict(row["field_origins"] or {}) if row else {}

    def fill_fee(
        self,
        entity_id: str,
        fee: Mapping[str, Any],
        origin: str,
        extraction_id: str,
        source_id: str,
        external_key: str,
    ) -> None:
        self._exec(
            "update public.events set fee_text = %s, is_free = %s where entity_id = %s",
            (fee["fee_text"], fee["is_free"], entity_id),
        )
        filled = {
            "by": origin,
            "extraction_id": extraction_id,
            "filled_from": source_id,
            "filled_key": external_key,
        }
        self._exec(
            "update public.entities set field_origins = field_origins || %s where id = %s",
            (Jsonb(dict.fromkeys(fee, filled)), entity_id),
        )

    def own_fee(self, entity_id: str, origin: str, extraction_id: str) -> dict[str, Any]:
        owned = dict.fromkeys(FEE_FIELDS, {"by": origin, "extraction_id": extraction_id})
        self._exec(
            "update public.entities set field_origins = field_origins || %s where id = %s",
            (Jsonb(owned), entity_id),
        )
        return owned

    def add_entity_source(
        self, entity_id: str, source_id: str, external_key: str, source_url: str, document_id: str, now: datetime
    ) -> None:
        self._exec(
            """
            insert into public.entity_sources
              (entity_id, source_id, external_key, source_url, last_document_id, first_seen_at, last_seen_at)
            values (%s, %s, %s, %s, %s, %s, %s)
            """,
            (entity_id, source_id, external_key, source_url, document_id, now, now),
        )

    def load_snapshot(self, entity_id: str, kind: str) -> dict[str, Any]:
        return self.load_snapshots([entity_id], kind)[entity_id]

    def load_snapshots(self, entity_ids: list[str], kind: str) -> dict[str, dict[str, Any]]:
        detail = (
            """
            v.event_status::text as event_status, v.venue_name, v.address,
              extensions.st_y(v.location::extensions.geometry) as latitude,
              extensions.st_x(v.location::extensions.geometry) as longitude,
              v.is_free, v.fee_text, v.audiences, v.official_url, v.application_url
            from public.entities e left join public.events v on v.entity_id = e.id
            """
            if kind == "event"
            else """
            v.address,
              extensions.st_y(v.location::extensions.geometry) as latitude,
              extensions.st_x(v.location::extensions.geometry) as longitude,
              v.hours_text, v.closed_days_text, v.is_free, v.fee_text, v.reservation_text, v.conditions_text,
              v.access_text, v.official_url
            from public.entities e left join public.places v on v.entity_id = e.id
            """
        )
        rows = self._all(
            f"""
            select e.id, e.name, e.summary, c.slug as city_slug, g.slug as category_slug, {detail}
            left join public.cities c on c.id = e.city_id
            left join public.categories g on g.id = e.category_id
            where e.id = any(%s::uuid[])
            """,
            (entity_ids,),
        )
        found = {str(row.pop("id")): row for row in rows}
        if kind == "event":
            for snap in found.values():
                snap |= {"audiences": list(snap["audiences"] or []), "occurrences": []}
            for o in self._all(
                """
                select event_id, starts_on, ends_on, start_time, end_time from public.event_occurrences
                where event_id = any(%s::uuid[]) order by starts_on, ends_on, start_time
                """,
                (entity_ids,),
            ):
                found[str(o["event_id"])]["occurrences"].append(
                    {
                        "starts_on": o["starts_on"].isoformat(),
                        "ends_on": o["ends_on"].isoformat(),
                        "start_time": _time_text(o["start_time"]),
                        "end_time": _time_text(o["end_time"]),
                    }
                )
        else:
            for snap in found.values():
                snap["amenities"] = {}
            for a in self._all(
                "select place_id, amenity, value::text as value from public.place_amenities"
                " where place_id = any(%s::uuid[])",
                (entity_ids,),
            ):
                found[str(a["place_id"])]["amenities"][a["amenity"]] = a["value"]
        return found

    def create_entity(
        self,
        record: Record,
        source_id: str,
        document_id: str,
        extraction_id: str,
        status: str,
        verification: str,
        origin: str,
        now: datetime,
        verified_at: datetime | None = None,
    ) -> str:
        published_at = now if status == "published" else None
        verified_at = (verified_at or now) if status == "published" else None
        origins = {
            name: {"by": origin, "extraction_id": extraction_id}
            for name, value in record.model_dump(mode="json").items()
            if value not in (None, [], {})
            and name not in ("external_key", "source_url", "evidence", "kind", "flags", "organizer_name", "verified_at")
        }
        row = self._one(
            """
            insert into public.entities
              (kind, status, verification, name, summary, city_id, category_id, search_extra, field_origins,
               first_seen_at, last_fetched_at, last_verified_at, published_at)
            values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) returning id
            """,
            (
                record.kind,
                status,
                verification,
                record.name,
                record.summary,
                self.city_id(record.city_slug),
                self.category_id(record.kind, record.category_slug),
                _search_extra(record),
                Jsonb(origins),
                now,
                now,
                verified_at,
                published_at,
            ),
        )
        assert row is not None
        entity_id = str(row["id"])
        self._write_detail(entity_id, record, insert=True)
        self.add_entity_source(entity_id, source_id, record.external_key, record.source_url, document_id, now)
        return entity_id

    def update_entity(
        self,
        entity_id: str,
        record: Record,
        updates: dict[str, Any],
        origins: dict[str, Any],
        origin: str,
        extraction_id: str,
        verified: bool,
        now: datetime,
        verified_at: datetime | None = None,
    ) -> None:
        new_origins = dict(origins)
        moved = "address" in updates and "latitude" not in updates and origins.get("latitude") == DERIVED_LOCATION
        if moved:
            self._exec("update public.places set location = null where entity_id = %s", (entity_id,))
            new_origins = {k: v for k, v in origins.items() if k not in ("latitude", "longitude")}
        for name in updates:
            new_origins[name] = {"by": origin, "extraction_id": extraction_id}
        entity_updates = {k: v for k, v in updates.items() if k in ("name", "summary", "city_slug", "category_slug")}
        self._exec(
            """
            update public.entities set
              name = coalesce(%s, name),
              summary = case when %s then %s else summary end,
              city_id = case when %s then %s else city_id end,
              category_id = case when %s then %s else category_id end,
              search_extra = %s,
              field_origins = %s,
              last_fetched_at = %s,
              last_verified_at = case when %s then greatest(last_verified_at, %s) else last_verified_at end
            where id = %s
            """,
            (
                entity_updates.get("name"),
                "summary" in entity_updates,
                entity_updates.get("summary"),
                "city_slug" in entity_updates,
                self.city_id(entity_updates.get("city_slug")),
                "category_slug" in entity_updates,
                self.category_id(record.kind, entity_updates.get("category_slug")),
                _search_extra(record),
                Jsonb(new_origins),
                now,
                verified,
                verified_at or now,
                entity_id,
            ),
        )
        if set(updates) - {"name", "summary", "city_slug", "category_slug"}:
            self._write_detail(entity_id, record, insert=False, only=set(updates))

    def touch_fetched(self, entity_id: str, verified: bool, now: datetime, verified_at: datetime | None = None) -> None:
        self._exec(
            """
            update public.entities set last_fetched_at = %s,
              last_verified_at = case when %s then greatest(last_verified_at, %s) else last_verified_at end
            where id = %s
            """,
            (now, verified, verified_at or now, entity_id),
        )

    def touch_skipped(self, fetched: list[str], checked: list[str], now: datetime) -> None:
        self._exec(
            """
            update public.entities set last_fetched_at = %s,
              last_verified_at = case when id = any(%s::uuid[]) then greatest(last_verified_at, %s)
                else last_verified_at end
            where id = any(%s::uuid[])
            """,
            (now, checked, now, fetched),
        )

    def mark_seen(self, source_id: str, external_key: str, document_id: str, now: datetime) -> None:
        self._exec(
            """
            update public.entity_sources set last_seen_at = %s, last_document_id = %s, missed_count = 0,
              missing_since = null
            where source_id = %s and external_key = %s
            """,
            (now, document_id, source_id, external_key),
        )

    def mark_missing(self, source_id: str, job_started_at: datetime, now: datetime) -> list[dict[str, Any]]:
        return self._all(
            """
            update public.entity_sources set missed_count = missed_count + 1,
              missing_since = coalesce(missing_since, %s)
            where source_id = %s and last_seen_at < %s
            returning entity_id, missed_count
            """,
            (now, source_id, job_started_at),
        )

    def mark_stale(self, entity_id: str, stale_after: int) -> bool:
        row = self._one(
            """
            update public.entities e set status = 'stale'
            where e.id = %s and e.status = 'published'
              and not exists (
                select 1 from public.events ev
                where ev.entity_id = e.id and ev.ends_at is not null and ev.ends_at < now()
              )
              and not exists (
                select 1 from public.entity_sources s join public.sources src on src.id = s.source_id
                where s.entity_id = e.id and src.slug = any(%s) and s.missed_count = 0
              )
              and not exists (
                select 1 from public.entity_revisions r
                where r.entity_id = e.id and r.actor = 'human' and r.changes #>> '{status,after}' = 'published'
                  and r.created_at > (
                    select max(s.missing_since) from public.entity_sources s
                    where s.entity_id = e.id and s.missed_count >= %s
                  )
              )
            returning id
            """,
            (entity_id, list(KEEPS_ITS_OWN_FACTS), stale_after),
        )
        if row is None:
            return False
        self.add_revision(entity_id, "system", "not found in source", [], None)
        self.open_review(entity_id, "stale", None, {"cause": "missing_from_source"})
        return True

    def restore_found_again(self, source_id: str, seen_since: datetime, stale_after: int, now: datetime) -> int:
        rows = self._all(
            """
            update public.entities e set status = 'published'
            where e.status = 'stale'
              and exists (
                select 1 from public.entity_sources s
                where s.entity_id = e.id and s.source_id = %s and s.last_seen_at >= %s
              )
              and not exists (
                select 1 from public.entity_sources s where s.entity_id = e.id and s.missed_count >= %s
              )
            returning e.id, 'stale' as before
            """,
            (source_id, seen_since, stale_after),
        )
        self._record_status_changes(rows, FOUND_AGAIN_REASON, "published", now)
        return len(rows)

    def archive_ended_events(self, shown_since: date, now: datetime) -> int:
        rows = self._all(
            """
            with ended as (
              select e.id, e.status::text as before
              from public.entities e
              join lateral (
                select max(o.ends_on) as last_day from public.event_occurrences o where o.event_id = e.id
              ) d on true
              left join lateral (
                select r.actor, r.created_at from public.entity_revisions r
                where r.entity_id = e.id and r.changes ? 'status'
                order by r.created_at desc limit 1
              ) latest on true
              where e.kind = 'event' and e.status in ('published', 'stale') and d.last_day < %s
                and not (
                  latest.actor is not distinct from 'human'
                  and exists (
                    select 1 from public.entity_revisions off
                    where off.entity_id = e.id and off.actor = 'system' and off.reason = %s
                      and off.created_at < latest.created_at
                      and (off.created_at at time zone 'Asia/Tokyo')::date > d.last_day
                  )
                )
              for update of e
            )
            update public.entities e set status = 'archived'
            from ended where e.id = ended.id
            returning e.id, ended.before
            """,
            (shown_since, EVENT_ENDED_REASON),
        )
        self._record_status_changes(rows, EVENT_ENDED_REASON, "archived", now)
        return len(rows)

    def restore_rescheduled_events(self, shown_since: date, now: datetime) -> int:
        rows = self._all(
            """
            with back as (
              select e.id, latest.changes #>> '{status,before}' as earlier
              from public.entities e
              join lateral (
                select r.actor, r.reason, r.changes from public.entity_revisions r
                where r.entity_id = e.id and r.changes ? 'status'
                order by r.created_at desc limit 1
              ) latest on true
              where e.kind = 'event' and e.status = 'archived'
                and latest.actor = 'system' and latest.reason = %s
                and latest.changes #>> '{status,before}' in ('published', 'stale')
                and exists (
                  select 1 from public.event_occurrences o where o.event_id = e.id and o.ends_on >= %s
                )
              for update of e
            )
            update public.entities e set status = back.earlier::public.entity_status
            from back where e.id = back.id
            returning e.id, 'archived' as before, back.earlier as after
            """,
            (EVENT_ENDED_REASON, shown_since),
        )
        for row in rows:
            self._record_status_changes([row], EVENT_RESCHEDULED_REASON, row["after"], now)
        return len(rows)

    def _record_status_changes(self, rows: list[dict[str, Any]], reason: str, after: str, now: datetime) -> None:
        for row in rows:
            self._exec(
                """
                insert into public.entity_revisions (entity_id, actor, reason, changes, created_at)
                values (%s, 'system', %s, %s, %s)
                """,
                (row["id"], reason, Jsonb({"status": {"before": row["before"], "after": after}}), now),
            )

    def city_places(self, city_slug: str | None) -> list[tuple[str, str]]:
        if not city_slug:
            return []
        rows = self._all(
            """
            select e.id, e.name from public.entities e
            join public.cities c on c.id = e.city_id
            where c.slug = %s and e.kind <> 'event' and e.status in ('published', 'stale')
            """,
            (city_slug,),
        )
        return [(str(row["id"]), row["name"]) for row in rows]

    def events_to_link(self) -> list[dict[str, Any]]:
        return self._all(
            """
            select e.id, ev.venue_name, ev.place_id, c.slug as city_slug
            from public.events ev join public.entities e on e.id = ev.entity_id
            left join public.cities c on c.id = e.city_id
            where (ev.place_id is not null or ev.venue_name is not null) and e.status <> 'archived'
              and coalesce(e.field_origins -> 'place_id' ->> 'by', '') <> 'human'
            order by e.created_at, e.id
            """
        )

    def link_event_place(self, event_id: str, place_id: str) -> bool:
        row = self._one(
            """
            update public.events ev set place_id = %s,
              location = coalesce(ev.location, (select p.location from public.places p where p.entity_id = %s))
            from public.entities e
            where ev.entity_id = %s and e.id = ev.entity_id and ev.place_id is null
              and coalesce(e.field_origins -> 'place_id' ->> 'by', '') <> 'human'
            returning ev.entity_id
            """,
            (place_id, place_id, event_id),
        )
        if row is None:
            return False
        self._exec(
            """
            update public.entities set field_origins = field_origins || jsonb_build_object(
              'place_id', jsonb_build_object('by', 'rule', 'matched', 'venue_name'))
            where id = %s
            """,
            (event_id,),
        )
        self._exec(
            """
            insert into public.entity_relations (from_id, to_id, relation) values (%s, %s, 'held_at')
            on conflict do nothing
            """,
            (event_id, place_id),
        )
        return True

    def unlink_event_place(self, event_id: str) -> None:
        row = self._one(
            """
            with linked as (
              select ev.entity_id, ev.place_id, e.field_origins ? 'latitude' as located_by_source
              from public.events ev join public.entities e on e.id = ev.entity_id
              where ev.entity_id = %s and ev.place_id is not null
                and coalesce(e.field_origins -> 'place_id' ->> 'by', '') <> 'human'
            )
            update public.events ev set place_id = null,
              location = case when linked.located_by_source then ev.location end
            from linked where ev.entity_id = linked.entity_id
            returning linked.place_id
            """,
            (event_id,),
        )
        if row is None:
            return
        self._exec("update public.entities set field_origins = field_origins - 'place_id' where id = %s", (event_id,))
        self._exec(
            "delete from public.entity_relations where from_id = %s and to_id = %s and relation = 'held_at'",
            (event_id, row["place_id"]),
        )

    def duplicate_neighbours(self, entity_id: str, kind: str, meters: int) -> list[dict[str, Any]]:
        if kind == "event":
            return self._all(
                """
                select distinct e.id, e.name from public.event_occurrences mine
                join public.event_occurrences theirs on theirs.starts_on = mine.starts_on
                  and theirs.event_id <> mine.event_id
                join public.entities e on e.id = theirs.event_id
                join public.entities me on me.id = mine.event_id
                where mine.event_id = %s and e.city_id is not distinct from me.city_id
                  and e.status <> 'archived'
                """,
                (entity_id,),
            )
        return self._all(
            """
            with located as (
              select p.entity_id, p.address, x.city_id, x.name, x.status,
                case when x.field_origins -> 'latitude' ->> 'matched' is distinct from 'address'
                  then p.location end as location
              from public.places p join public.entities x on x.id = p.entity_id
            )
            select theirs.entity_id as id, theirs.name, theirs.address,
              extensions.st_distance(theirs.location, mine.location) as distance
            from located mine
            join located theirs on theirs.entity_id <> mine.entity_id
            where mine.entity_id = %s and theirs.status <> 'archived'
              and (
                extensions.st_dwithin(theirs.location, mine.location, %s)
                or ((mine.location is null or theirs.location is null)
                  and theirs.city_id is not distinct from mine.city_id)
              )
            """,
            (entity_id, meters),
        )

    def places_to_locate(self) -> list[dict[str, Any]]:
        return self._all(
            """
            select e.id, p.address, extensions.st_y(p.location::extensions.geometry) as latitude,
              extensions.st_x(p.location::extensions.geometry) as longitude
            from public.entities e join public.places p on p.entity_id = e.id
            where e.status <> 'archived'
              and coalesce(e.field_origins -> 'latitude' ->> 'by', '') <> 'human'
              and (p.location is null or e.field_origins -> 'latitude' = %s)
            order by e.created_at, e.id
            for update of e
            """,
            (Jsonb(DERIVED_LOCATION),),
        )

    def set_derived_location(self, place: dict[str, Any], point: tuple[float, float] | None) -> None:
        latitude, longitude = point or (None, None)
        self._exec(
            f"""
            update public.places set location = case when %s::float8 is null then null else {POINT} end
            where entity_id = %s
            """,
            (latitude, longitude, latitude, place["id"]),
        )
        origins = {"latitude": DERIVED_LOCATION, "longitude": DERIVED_LOCATION} if point else {}
        self._exec(
            "update public.entities set field_origins = (field_origins - 'latitude' - 'longitude') || %s where id = %s",
            (Jsonb(origins), place["id"]),
        )
        changes = [
            Change("latitude", place["latitude"], latitude),
            Change("longitude", place["longitude"], longitude),
        ]
        self.add_revision(str(place["id"]), "rule", "located by address", changes, None)

    def events_to_classify(self) -> list[dict[str, Any]]:
        return self._all(
            """
            select e.id, e.name, v.audiences, g.slug from public.entities e
            join public.events v on v.entity_id = e.id
            left join public.categories g on g.id = e.category_id
            where e.kind = 'event' and e.status <> 'archived'
              and coalesce(e.field_origins -> 'category_slug' ->> 'by', '') <> 'human'
              and (e.category_id is null or e.field_origins -> 'category_slug' = '{"by": "rule"}'::jsonb)
            order by e.created_at, e.id
            """
        )

    def confirm_category(self, entity_id: str, origin: str, extraction_id: str) -> dict[str, Any]:
        confirmed = {"category_slug": {"by": origin, "extraction_id": extraction_id}}
        row = self._one(
            """
            update public.entities set field_origins = field_origins || %s
            where id = %s and field_origins -> 'category_slug' = '{"by": "rule"}'::jsonb
            returning id
            """,
            (Jsonb(confirmed), entity_id),
        )
        return confirmed if row else {}

    def set_event_category(
        self, entity_id: str, slug: str | None, before: str | None = None, reason: str = "classified by name"
    ) -> bool:
        category_id = self.category_id("event", slug)
        row = self._one(
            """
            update public.entities
            set category_id = %s, field_origins = field_origins || %s
            where id = %s and kind = 'event' and category_id is not distinct from %s
              and coalesce(field_origins -> 'category_slug' ->> 'by', '') <> 'human'
            returning id
            """,
            (category_id, Jsonb({"category_slug": {"by": "rule"}}), entity_id, self.category_id("event", before)),
        )
        if row is None:
            return False
        self.add_revision(entity_id, "rule", reason, [Change("category_slug", before, slug)], None)
        return True

    def dedupe_targets(self, ids: list[str] | None = None) -> list[dict[str, Any]]:
        return self._all(
            """
            select e.id, e.kind::text as kind, e.name, p.address
            from public.entities e
            left join public.places p on p.entity_id = e.id
            where e.status <> 'archived' and (%s::uuid[] is null or e.id = any(%s::uuid[]))
            order by e.created_at, e.id
            """,
            (ids, ids),
        )

    def add_duplicate_candidate(self, a: str, b: str, score: float, evidence: dict[str, Any]) -> bool:
        first, second = sorted((a, b))
        row = self._one(
            """
            insert into public.duplicate_candidates (entity_a, entity_b, score, evidence, decision, decided_at)
            values (%s, %s, %s, %s, 'different', now())
            on conflict (entity_a, entity_b) do nothing
            returning id
            """,
            (first, second, round(score, 3), Jsonb(evidence)),
        )
        return row is not None

    def add_revision(
        self,
        entity_id: str,
        actor: str,
        reason: str,
        changes: list[Change],
        extraction_id: str | None,
    ) -> None:
        self._exec(
            """
            insert into public.entity_revisions (entity_id, actor, extraction_id, reason, changes)
            values (%s, %s, %s, %s, %s)
            """,
            (
                entity_id,
                actor,
                extraction_id,
                reason,
                Jsonb({c.field: {"before": c.before, "after": c.after} for c in changes}),
            ),
        )

    def open_review(
        self,
        entity_id: str,
        reason: str,
        extraction_id: str | None,
        detail: dict[str, Any] | None = None,
    ) -> None:
        if reason in AUTO_APPROVED_REASONS:
            self._exec(
                """
                insert into public.review_queue
                  (entity_id, extraction_id, reason, detail, state, resolved_at, resolution)
                values (%s, %s, %s, %s, 'approved', now(), '{"auto": true}')
                """,
                (entity_id, extraction_id, reason, Jsonb(detail or {})),
            )
            return
        self._exec(
            """
            insert into public.review_queue (entity_id, extraction_id, reason, detail)
            values (%s, %s, %s, %s)
            on conflict (entity_id, reason) where state = 'open' do nothing
            """,
            (entity_id, extraction_id, reason, Jsonb(detail or {})),
        )

    def _write_detail(self, entity_id: str, record: Record, insert: bool, only: set[str] | None = None) -> None:
        if isinstance(record, PlaceRecord):
            self._write_place(entity_id, record, insert, only or set())
            if insert or (only and "amenities" in only):
                self._exec("delete from public.place_amenities where place_id = %s", (entity_id,))
                for amenity, value in record.amenities.items():
                    self._exec(
                        "insert into public.place_amenities (place_id, amenity, value) values (%s, %s, %s)",
                        (entity_id, amenity, value),
                    )
        else:
            self._write_event(entity_id, record, insert, only or set())
            if insert or (only and "occurrences" in only):
                self._exec("delete from public.event_occurrences where event_id = %s", (entity_id,))
                for o in record.occurrences:
                    self._exec(
                        """
                        insert into public.event_occurrences (event_id, starts_on, ends_on, start_time, end_time)
                        values (%s, %s, %s, %s, %s) on conflict do nothing
                        """,
                        (entity_id, o.starts_on, o.ends_on, o.start_time, o.end_time),
                    )

    def _location_params(self, record: Record) -> tuple[Any, Any]:
        return record.longitude, record.latitude

    def _write_place(self, entity_id: str, r: PlaceRecord, insert: bool, only: set[str]) -> None:
        lng, lat = self._location_params(r)
        values = (
            r.address,
            lng,
            lat,
            r.hours_text,
            r.closed_days_text,
            r.is_free,
            r.fee_text,
            r.reservation_text,
            r.conditions_text,
            r.access_text,
            r.official_url,
        )
        location = f"case when %s::float8 is null then null else {POINT} end"
        if insert:
            self._exec(
                f"""
                insert into public.places
                  (entity_id, kind, address, location, hours_text, closed_days_text, is_free, fee_text,
                   reservation_text, conditions_text, access_text, official_url)
                values (%s, %s, %s, {location}, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (entity_id, r.kind, values[0], lat, lng, lat, *values[3:]),
            )
        else:
            self._update_detail("places", entity_id, r, PLACE_COLUMNS, only)

    def _write_event(self, entity_id: str, r: EventRecord, insert: bool, only: set[str]) -> None:
        lng, lat = self._location_params(r)
        starts_at, ends_at, all_day = event_bounds(r.occurrences)
        location = f"case when %s::float8 is null then null else {POINT} end"
        params = (
            starts_at,
            ends_at,
            all_day,
            r.event_status,
            r.venue_name,
            r.address,
            lat,
            lng,
            lat,
            r.is_free,
            r.fee_text,
            r.audiences,
            r.official_url,
            r.application_url,
        )
        if insert:
            self._exec(
                f"""
                insert into public.events
                  (entity_id, starts_at, ends_at, all_day, event_status, venue_name, address, location, is_free,
                   fee_text, audiences, official_url, application_url)
                values (%s, %s, %s, %s, %s, %s, %s, {location}, %s, %s, %s, %s, %s)
                """,
                (entity_id, *params),
            )
        else:
            self._update_detail("events", entity_id, r, EVENT_COLUMNS, only)

    def _update_detail(
        self, table: str, entity_id: str, record: Record, columns: tuple[str, ...], only: set[str]
    ) -> None:
        assignments: list[str] = []
        params: list[Any] = []
        for column in columns:
            if column in only:
                assignments.append(f"{column} = %s")
                params.append(getattr(record, column))
        if only & {"latitude", "longitude"}:
            latitude, longitude = self._coordinates(table, entity_id, record, only)
            assignments.append(f"location = case when %s::float8 is null then null else {POINT} end")
            params.extend((latitude, longitude, latitude))
        if isinstance(record, EventRecord) and "occurrences" in only:
            assignments.append("starts_at = %s, ends_at = %s, all_day = %s")
            params.extend(event_bounds(record.occurrences))
        if not assignments:
            return
        self._exec(f"update public.{table} set {', '.join(assignments)} where entity_id = %s", (*params, entity_id))

    def _coordinates(self, table: str, entity_id: str, record: Record, only: set[str]) -> tuple[Any, Any]:
        if {"latitude", "longitude"} <= only:
            return record.latitude, record.longitude
        current = self._one(
            f"""
            select extensions.st_y(location::extensions.geometry) as latitude,
              extensions.st_x(location::extensions.geometry) as longitude
            from public.{table} where entity_id = %s
            """,
            (entity_id,),
        ) or {"latitude": None, "longitude": None}
        latitude = record.latitude if "latitude" in only else current["latitude"]
        longitude = record.longitude if "longitude" in only else current["longitude"]
        return latitude, longitude


def _search_extra(record: Record) -> str | None:
    parts = [record.address]
    if isinstance(record, EventRecord):
        parts.append(record.venue_name)
    text = " ".join(p for p in parts if p)
    return text or None


def utcnow() -> datetime:
    return datetime.now(UTC)
