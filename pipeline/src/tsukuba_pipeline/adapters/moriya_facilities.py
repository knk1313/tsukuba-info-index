import io
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import timedelta

import openpyxl

from tsukuba_pipeline.adapters.base import ExtractContext, SourceSpec
from tsukuba_pipeline.adapters.official_pages import official_pages, with_official_pages
from tsukuba_pipeline.adapters.sports_hours import sports_hours, with_checked_hours
from tsukuba_pipeline.adapters.standard_facilities import classify_facility
from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.records import PlaceRecord, Record

BASE = "https://www.city.moriya.ibaraki.jp/_res/projects/default_project/_page_/001/005/521/"
DATASET_PAGE = "https://www.city.moriya.ibaraki.jp/shisei/toukei/1005521.html"
FACILITIES_URL = BASE + "sisetsu.xlsx"
SPORTS_URL = BASE + "sports.xlsx"
LISTED_IN_BOTH = frozenset({"常総運動公園"})
OUTDATED_NOTES = frozenset({"常総運動公園"})


def _text(value: object) -> str | None:
    if value is None:
        return None
    text = " ".join(str(value).split())
    return text or None


def _address(value: str | None) -> str | None:
    if value is None:
        return None
    if value.startswith("茨城県"):
        return value
    if value.startswith("守谷市"):
        return "茨城県" + value
    return "茨城県守谷市" + value


def parse_moriya_workbook(body: bytes, sports: bool) -> list[PlaceRecord]:
    sheet = openpyxl.load_workbook(io.BytesIO(body), read_only=True, data_only=True).worksheets[0]
    rows = sheet.iter_rows(values_only=True)
    header = [(_text(cell) or "") for cell in next(rows)]
    records: list[PlaceRecord] = []
    for row in rows:
        values = {name: _text(cell) for name, cell in zip(header, row, strict=False) if name}
        name = values.get("施設名")
        if not name or (not sports and name in LISTED_IN_BOTH):
            continue
        category = classify_facility(name)
        if category is None:
            continue
        note = values.get("備考")
        records.append(
            PlaceRecord(
                kind="facility",
                external_key=f"{'sports' if sports else 'facility'}:{name}",
                source_url=DATASET_PAGE,
                name=name,
                city_slug="moriya",
                category_slug=category,
                summary=None if sports else note,
                fee_text=note if sports and name not in OUTDATED_NOTES else None,
                address=_address(values.get("住所")),
                hours_text=values.get("業務時間等"),
            )
        )
    return records


@dataclass(frozen=True)
class MoriyaFacilitiesAdapter:
    spec: SourceSpec

    def fetch(self, fetcher: PoliteFetcher) -> Sequence[FetchResult]:
        return [fetcher.get(FACILITIES_URL), fetcher.get(SPORTS_URL)]

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        sports = document.url == SPORTS_URL
        records = parse_moriya_workbook(document.body, sports=sports)
        kind = "sports:" if sports else "facility:"
        records = with_checked_hours(records, sports_hours("moriya", kind))
        return with_official_pages(records, official_pages(self.spec.slug, kind))


MORIYA_FACILITIES = MoriyaFacilitiesAdapter(
    spec=SourceSpec(
        slug="moriya-facilities",
        name="守谷市 公共施設一覧・スポーツ施設一覧（オープンデータ）",
        url=DATASET_PAGE,
        fetch_method="xlsx",
        license="CC BY 4.0",
        attribution="守谷市「公共施設一覧」「スポーツ施設一覧」（CC BY）を加工して作成",
        commercial_use="allowed",
        permission_required=False,
        fetch_interval=timedelta(days=7),
        open_data=True,
        notes="2024年1月公開。緯度経度はない。スポーツ施設の備考は料金と予約の記載のため、料金の欄に入れる。常総運動公園は両方の一覧にあるため、スポーツ施設一覧だけから取り、古い備考は使わない。スポーツ施設の利用時間と、公民館の休み、工事などの長い休館は、市のページで確かめてsports_hours.jsonに手で入れる",
    )
)
