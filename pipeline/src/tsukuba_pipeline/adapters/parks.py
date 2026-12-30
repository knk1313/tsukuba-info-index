import io
import re
import unicodedata
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import timedelta

import openpyxl

from tsukuba_pipeline.adapters.base import ExtractContext, SourceSpec
from tsukuba_pipeline.adapters.facilities import PORTAL, StandardFacilityAdapter
from tsukuba_pipeline.adapters.official_pages import official_pages, with_official_pages
from tsukuba_pipeline.adapters.park_facilities import DATA_FILE, parse_park_facilities, with_facilities
from tsukuba_pipeline.adapters.park_positions import park_positions, with_positions
from tsukuba_pipeline.adapters.standard_facilities import StandardFacilityOptions, classify_spot
from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.records import AmenityValue, PlaceRecord, Record

TSUKUBA_PARKS_URL = "https://www.city.tsukuba.lg.jp/material/files/group/131/kouen-ichiran.xlsx"
TSUKUBA_PARKS_PAGE = "https://www.city.tsukuba.lg.jp/kankobunka/kouen/1001694.html"
TSUKUBA_PARK_TYPES = ("総合", "運動", "地区", "近隣")

MORIYA_PARKS_URL = "https://www.city.moriya.ibaraki.jp/_res/projects/default_project/_page_/001/005/521/kouen.xlsx"
MORIYA_DATASET_PAGE = "https://www.city.moriya.ibaraki.jp/shisei/toukei/1005521.html"


def _text(value: object) -> str | None:
    if value is None:
        return None
    text = " ".join(str(value).split())
    return text or None


def _rows(body: bytes) -> list[tuple]:
    sheet = openpyxl.load_workbook(io.BytesIO(body), read_only=True, data_only=True).worksheets[0]
    return list(sheet.iter_rows(values_only=True))


def _parking(value: object) -> tuple[dict[str, AmenityValue], str | None]:
    text = "".join(unicodedata.normalize("NFKC", _text(value) or "").split())
    if re.fullmatch(r"\d+", text):
        text = f"{int(text)}台"
    if text in ("無", "無し", "なし", "0台"):
        return {"parking": "no"}, None
    if text in ("有", "有り", "あり"):
        return {"parking": "yes"}, None
    elsewhere = re.search(r"近隣|隣接|周辺|付近|近く|臨時", text)
    own_spaces = re.search(r"(?<![\d,])0*[1-9][\d,]*台", text)
    if re.match(r"無し|なし|0台|無[^\w]", text) and (elsewhere or not own_spaces):
        return {"parking": "no"}, f"駐車場：{text}"
    simple = re.fullmatch(r"([\d,]+)台(\(有料\))?", text)
    if simple:
        return {"parking": "yes"}, f"駐車場{simple[1].replace(',', '')}台{'（有料）' if simple[2] else ''}"
    if re.search(r"\d台", text):
        denied = re.search(r"無し|なし|^0台|^無(?!料)", text)
        if denied and (elsewhere or not own_spaces or denied.start() < own_spaces.start()):
            return {}, f"駐車場：{text}"
        return {"parking": "yes"}, f"駐車場：{text}"
    return {}, None


def parse_tsukuba_parks(body: bytes) -> list[PlaceRecord]:
    rows = _rows(body)
    header_index = next(i for i, row in enumerate(rows) if row and row[0] == "公園種別")
    labels = [_text(cell) for cell in rows[header_index]]
    if "駐車場" not in labels or "備考" not in labels:
        raise ValueError("つくば市の公園の表に、駐車場か備考の列が見つからない")
    parking_column, note_column = labels.index("駐車場"), labels.index("備考")
    records: list[PlaceRecord] = []
    for row in rows[header_index + 1 :]:
        park_type, number, name = _text(row[0]), _text(row[1]), _text(row[2])
        if park_type not in TSUKUBA_PARK_TYPES or not name or not number:
            continue
        town, lot = _text(row[7]), _text(row[8])
        amenities, access = _parking(row[parking_column])
        note = _text(row[note_column])
        address = "茨城県つくば市" + "".join(part for part in (town, lot) if part) if town else None
        records.append(
            PlaceRecord(
                kind="spot",
                external_key=f"{park_type}:{number}",
                source_url=TSUKUBA_PARKS_PAGE,
                name=name.replace("　", " "),
                city_slug="tsukuba",
                category_slug="park",
                summary=f"特徴：{note.replace('・', '、')}" if note else None,
                address=address,
                access_text=access,
                amenities=amenities,
            )
        )
    return records


def _play(note: str) -> dict[str, AmenityValue]:
    listed = re.search(r"(?:^|\s)遊具等[：:]\s*(\S+)", note)
    items = re.split("[，,、]", listed[1]) if listed else []
    found: dict[str, AmenityValue] = {}
    if any("砂場" not in item for item in items if item):
        found["playground"] = "yes"
    if any("砂場" in item for item in items):
        found["sandbox"] = "yes"
    return found


def parse_moriya_parks(body: bytes) -> list[PlaceRecord]:
    rows = _rows(body)
    header = [_text(cell) or "" for cell in rows[0]]
    records: list[PlaceRecord] = []
    for row in rows[1:]:
        values = {name: _text(cell) for name, cell in zip(header, row, strict=False) if name}
        name, note = values.get("名称"), values.get("備考")
        if not name or not note or "緑地" in name:
            continue
        address = values.get("住所")
        if address and not address.startswith("茨城県"):
            address = "茨城県" + address if address.startswith("守谷市") else "茨城県守谷市" + address
        records.append(
            PlaceRecord(
                kind="spot",
                external_key=f"name:{name}",
                source_url=MORIYA_DATASET_PAGE,
                name=name,
                city_slug="moriya",
                category_slug="park",
                summary=note,
                address=address,
                amenities=_play(note),
            )
        )
    return records


@dataclass(frozen=True)
class WorkbookParkAdapter:
    spec: SourceSpec
    url: str
    city: str

    def fetch(self, fetcher: PoliteFetcher) -> Sequence[FetchResult]:
        return [fetcher.get(self.url)]

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        if self.city == "tsukuba":
            records = with_facilities(parse_tsukuba_parks(document.body), parse_park_facilities(DATA_FILE.read_bytes()))
        else:
            records = parse_moriya_parks(document.body)
        records = with_positions(records, park_positions(self.spec.slug))
        return with_official_pages(records, official_pages(self.spec.slug))


def _spec(slug: str, name: str, url: str, attribution: str, fetch_method: str, notes: str) -> SourceSpec:
    return SourceSpec(
        slug=slug,
        name=name,
        url=url,
        fetch_method=fetch_method,
        license="CC BY 4.0",
        attribution=attribution,
        commercial_use="allowed",
        permission_required=False,
        fetch_interval=timedelta(days=7),
        open_data=True,
        notes=notes,
    )


TSUKUBA_PARKS = WorkbookParkAdapter(
    spec=_spec(
        "tsukuba-parks",
        "つくば市 都市公園一覧（オープンデータ）",
        TSUKUBA_PARKS_PAGE,
        "つくば市「公園・緑地一覧」（CC BY 4.0）を加工して作成",
        "xlsx",
        "総合、運動、地区、近隣の公園だけを取り込む。街区公園と都市緑地は情報が名前と住所だけで、ページが薄くなるため除く。有料施設と駐車場の無料は、市のページで確かめてpark_facilities.jsonに手で入れる。住所から位置を付けられない公園の位置はpark_positions.jsonに手で入れる",
    ),
    url=TSUKUBA_PARKS_URL,
    city="tsukuba",
)

MORIYA_PARKS = WorkbookParkAdapter(
    spec=_spec(
        "moriya-parks",
        "守谷市 公園一覧（オープンデータ）",
        MORIYA_DATASET_PAGE,
        "守谷市「公園一覧」（CC BY）を加工して作成",
        "xlsx",
        "遊具などの備考がある公園だけを取り込む。緑地と備考のない公園は、ページが薄くなるため除く。住所から位置を付けられない公園の位置はpark_positions.jsonに手で入れる",
    ),
    url=MORIYA_PARKS_URL,
    city="moriya",
)

AMI_SPOTS = StandardFacilityAdapter(
    spec=_spec(
        "ami-spots",
        "阿見町 観光施設一覧（茨城オープンデータポータル）",
        f"{PORTAL}/",
        "阿見町「観光施設一覧」（茨城オープンデータポータル、CC BY 4.0）を加工して作成",
        "csv",
        "2026年2月公開",
    ),
    download_url=f"{PORTAL}/opendata_download.php?code=15288",
    options=StandardFacilityOptions(
        city_slug="ami",
        city_name="阿見町",
        prefecture_city_prefix="茨城県稲敷郡阿見町",
        dataset_url=f"{PORTAL}/",
        kind="spot",
        classifier=classify_spot,
    ),
)
