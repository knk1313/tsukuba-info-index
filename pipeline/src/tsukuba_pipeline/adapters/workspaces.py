import json
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path

from tsukuba_pipeline.adapters.ai_events import SITE_FACTS_LICENSE
from tsukuba_pipeline.adapters.base import ExtractContext, SourceSpec
from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.records import PlaceRecord, Record

LIST_PAGE = "https://tsukuba-about.com/workspaces"
DATA_FILE = Path(__file__).with_name("workspaces.json")


def _record(entry: dict) -> PlaceRecord:
    fields = dict(entry)
    record = PlaceRecord(
        kind="workspace",
        external_key=fields.pop("key"),
        verified_at=fields.pop("checked_at"),
        source_url=fields["official_url"],
        **fields,
    )
    if record.missing_required() or not record.category_slug or not record.evidence:
        raise ValueError(f"公開に要る項目か根拠がない: {record.external_key}")
    return record


def parse_workspaces(body: bytes, now: datetime | None = None) -> list[PlaceRecord]:
    records = [_record(entry) for entry in json.loads(body)]
    if len({record.external_key for record in records}) != len(records):
        raise ValueError("同じkeyの作業場所がある")
    limit = now or datetime.now(UTC)
    future = [record.external_key for record in records if record.verified_at and record.verified_at > limit]
    if future:
        raise ValueError(f"checked_atが未来の日時になっている: {', '.join(future)}")
    return records


@dataclass(frozen=True)
class WorkspacesAdapter:
    spec: SourceSpec

    def fetch(self, fetcher: PoliteFetcher | None) -> Sequence[FetchResult]:
        return [FetchResult(url=LIST_PAGE, status=200, content_type="application/json", body=DATA_FILE.read_bytes())]

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        return parse_workspaces(document.body)


WORKSPACES = WorkspacesAdapter(
    spec=SourceSpec(
        slug="workspaces",
        name="作業場所（各施設の公式サイトで確かめた一覧）",
        url=LIST_PAGE,
        fetch_method="manual",
        license=SITE_FACTS_LICENSE,
        attribution="施設の公式サイト",
        commercial_use="allowed",
        permission_required=False,
        fetch_interval=timedelta(days=1),
        open_data=False,
        notes="リポジトリのworkspaces.jsonに手で入れる。確認日時は、公式サイトを見た日時",
    )
)
