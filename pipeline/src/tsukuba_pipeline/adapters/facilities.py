from collections.abc import Sequence
from dataclasses import dataclass
from datetime import timedelta

from tsukuba_pipeline.adapters.base import ExtractContext, SourceSpec
from tsukuba_pipeline.adapters.sports_hours import sports_hours, with_hours_checked_by_name
from tsukuba_pipeline.adapters.standard_facilities import (
    StandardFacilityOptions,
    parse_standard_facilities,
)
from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.records import Record

CC_BY = "CC BY 4.0"
PORTAL = "https://www.ibaraki-opendata.jp"


@dataclass(frozen=True)
class StandardFacilityAdapter:
    spec: SourceSpec
    download_url: str
    options: StandardFacilityOptions

    def fetch(self, fetcher: PoliteFetcher) -> Sequence[FetchResult]:
        return [fetcher.get(self.download_url)]

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        records = parse_standard_facilities(document.body, self.options)
        return with_hours_checked_by_name(records, sports_hours(self.options.city_slug))


def _spec(slug: str, name: str, url: str, attribution: str, notes: str) -> SourceSpec:
    return SourceSpec(
        slug=slug,
        name=name,
        url=url,
        fetch_method="csv",
        license=CC_BY,
        attribution=attribution,
        commercial_use="allowed",
        permission_required=False,
        fetch_interval=timedelta(days=7),
        open_data=True,
        notes=notes,
    )


TSUCHIURA_FACILITIES = StandardFacilityAdapter(
    spec=_spec(
        "tsuchiura-facilities",
        "土浦市 公共施設一覧（オープンデータ）",
        "https://www.city.tsuchiura.lg.jp/opendata.php",
        "土浦市「公共施設一覧」（CC BY 4.0）を加工して作成",
        "2024年4月更新。緯度経度と利用時間つき。利用時間と休みは、市のページで確かめてsports_hours.jsonに手で入れたものを優先する",
    ),
    download_url="https://www.city.tsuchiura.lg.jp/opendata_download.php?code=51",
    options=StandardFacilityOptions(
        city_slug="tsuchiura",
        city_name="土浦市",
        prefecture_city_prefix="茨城県土浦市",
        dataset_url="https://www.city.tsuchiura.lg.jp/opendata.php",
    ),
)

AMI_FACILITIES = StandardFacilityAdapter(
    spec=_spec(
        "ami-facilities",
        "阿見町 公共施設一覧（茨城オープンデータポータル）",
        f"{PORTAL}/",
        "阿見町「公共施設一覧」（茨城オープンデータポータル、CC BY 4.0）を加工して作成",
        "2025年1月公開。IDの一部と番地が表計算ソフトで崩れているため、住所は連結表記を使う。年末年始の日付がない施設の時間と休みは、町のページで確かめてsports_hours.jsonに手で入れたものを優先する",
    ),
    download_url=f"{PORTAL}/opendata_download.php?code=14489",
    options=StandardFacilityOptions(
        city_slug="ami",
        city_name="阿見町",
        prefecture_city_prefix="茨城県稲敷郡阿見町",
        dataset_url=f"{PORTAL}/",
    ),
)

JOSO_FACILITIES = StandardFacilityAdapter(
    spec=_spec(
        "joso-facilities",
        "常総市 公共施設一覧（茨城オープンデータポータル）",
        f"{PORTAL}/",
        "常総市「公共施設一覧」（茨城オープンデータポータル、CC BY 4.0）を加工して作成",
        "2019年公開。一部の行は緯度経度の列に別の座標系の値が入っており、対象地域の範囲外の位置は使わない。時間と休みは、市のページで確かめてsports_hours.jsonに手で入れたものを優先する",
    ),
    download_url=f"{PORTAL}/opendata_download.php?code=1113",
    options=StandardFacilityOptions(
        city_slug="joso",
        city_name="常総市",
        prefecture_city_prefix="茨城県常総市",
        dataset_url=f"{PORTAL}/",
    ),
)
