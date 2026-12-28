import json
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path

from tsukuba_pipeline.adapters.ai_events import SITE_FACTS_LICENSE
from tsukuba_pipeline.adapters.base import EVENT_PICKS_SLUG, ExtractContext, SourceSpec
from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.records import EventRecord, Occurrence, Record

LIST_PAGE = "https://tsukuba-about.com/events"
DATA_DIR = Path(__file__).with_name("picked_events")
REQUIRED_EVIDENCE = ("name", "occurrences", "year")


def _record(entry: dict) -> EventRecord:
    fields = dict(entry)
    record = EventRecord(
        external_key=fields.pop("key"),
        verified_at=fields.pop("checked_at"),
        source_url=fields["official_url"],
        occurrences=[
            Occurrence(**{"ends_on": occurrence["starts_on"]} | occurrence) for occurrence in fields.pop("occurrences")
        ],
        **{"event_status": "scheduled"} | fields,
    )
    missing = [name for name in REQUIRED_EVIDENCE if not record.evidence.get(name)]
    if record.missing_required() or not record.category_slug or not record.summary or missing:
        raise ValueError(f"公開に要る項目か根拠がない: {record.external_key}")
    return record


def parse_picks(body: bytes, now: datetime | None = None) -> list[EventRecord]:
    records = [_record(entry) for entry in json.loads(body)]
    if len({record.external_key for record in records}) != len(records):
        raise ValueError("同じkeyの催しがある")
    limit = now or datetime.now(UTC)
    future = [record.external_key for record in records if record.verified_at and record.verified_at > limit]
    if future:
        raise ValueError(f"checked_atが未来の日時になっている: {', '.join(future)}")
    return records


@dataclass(frozen=True)
class EventPicksAdapter:
    spec: SourceSpec

    def fetch(self, fetcher: PoliteFetcher | None) -> Sequence[FetchResult]:
        return [
            FetchResult(
                url=f"{LIST_PAGE}#{path.stem}",
                status=200,
                content_type="application/json",
                body=path.read_bytes(),
            )
            for path in sorted(DATA_DIR.glob("*.json"))
        ]

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        return [
            record
            for record in parse_picks(document.body)
            if any(occurrence.ends_on >= context.today for occurrence in record.occurrences)
        ]


EVENT_PICKS = EventPicksAdapter(
    spec=SourceSpec(
        slug=EVENT_PICKS_SLUG,
        name="季節の催し（主催者と会場の公式サイトで確かめた一覧）",
        url=LIST_PAGE,
        fetch_method="manual",
        license=SITE_FACTS_LICENSE,
        attribution="主催者・会場の公式サイト",
        commercial_use="allowed",
        permission_required=False,
        fetch_interval=timedelta(days=1),
        open_data=False,
        notes="リポジトリのpicked_eventsに手で入れる。同じ催しがほかの情報源にあれば、そちらを優先する",
    )
)
