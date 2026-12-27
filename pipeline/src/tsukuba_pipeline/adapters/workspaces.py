from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path

from tsukuba_pipeline.adapters.ai_events import SITE_FACTS_LICENSE
from tsukuba_pipeline.adapters.base import ExtractContext, SourceSpec
from tsukuba_pipeline.adapters.hand_checked import parse_hand_checked
from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.records import PlaceRecord, Record

LIST_PAGE = "https://tsukuba-about.com/workspaces"
DATA_FILE = Path(__file__).with_name("workspaces.json")


def parse_workspaces(body: bytes, now: datetime | None = None) -> list[PlaceRecord]:
    return parse_hand_checked(body, "workspace", now)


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
