import io
import re
import unicodedata
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import timedelta
from urllib.parse import urljoin

import openpyxl

from tsukuba_pipeline.adapters.base import ExtractContext, PermanentExtractError, SourceSpec
from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.records import REGION_LATITUDE, REGION_LONGITUDE, PlaceRecord, Record

SITE = "https://www.city.tsukuba.lg.jp"
PAGES = (
    f"{SITE}/kankobunka/sports/shisetsu/24207.html",
    f"{SITE}/kosodate/kosodate/jidoukan/1001127.html",
    f"{SITE}/kosodate/kosodate/shien/1001133.html",
)
GROUND_WORDS = ("野球場", "ソフトボール場", "サッカー場", "多目的広場", "スタジアム", "グラウンド")
SHORT_CONTENTS = 20

Row = dict[str, object]


def _text(value: object) -> str | None:
    if value is None:
        return None
    plain = re.sub(r"[‐‑–—―−]", "-", unicodedata.normalize("NFKC", str(value)))
    plain = re.sub(r"(?<!\d):(?!\d)", "：", plain.replace("~", "〜"))
    return re.sub(r"[ \t]+", " ", plain).strip() or None


def _joined(value: object, separator: str = "、") -> str | None:
    text = _text(value)
    if text is None:
        return None
    return separator.join(part.strip() for part in re.split(r"\s*\n\s*", text) if part.strip()) or None


def _first_line(value: object) -> str | None:
    text = _text(value)
    return text.split("\n")[0].strip() or None if text else None


def _slashed(value: object) -> str | None:
    text = _joined(value)
    return re.sub(r"\s*/\s*", "・", text) if text else None


def _address(value: object, city: bool = True) -> str | None:
    text = _joined(value, " ")
    if text is None:
        return None
    if not city and not text.startswith("つくば市"):
        text = f"つくば市{text}"
    return f"茨城県{text}" if text.startswith("つくば市") and re.search(r"\d", text) else None


def _position(latitude: object, longitude: object) -> tuple[float | None, float | None]:
    try:
        lat, lon = float(str(latitude)), float(str(longitude))
    except (TypeError, ValueError):
        return None, None
    inside = REGION_LATITUDE[0] <= lat <= REGION_LATITUDE[1] and REGION_LONGITUDE[0] <= lon <= REGION_LONGITUDE[1]
    return (lat, lon) if inside else (None, None)


def _facts(*pairs: tuple[str, str | None]) -> str | None:
    return "。".join(f"{label}：{value}" for label, value in pairs if value) or None


def _sentences(*parts: str | None) -> str | None:
    return "。".join(part for part in parts if part) or None


def _sports(key: str, row: Row, name: str, summary: str | None, hours_text: str | None = None) -> PlaceRecord:
    remark = _joined(row.get("備考"))
    free = bool(remark) and remark.startswith("無料")
    rest = (remark[2:].lstrip("、 ") or None) if free and remark else remark
    about_booking = rest if rest and "予約" in rest else None
    applicant = _joined(row.get("利用申込先"))
    return PlaceRecord(
        kind="facility",
        external_key=f"{key}:{_text(row['施設名'])}",
        source_url=PAGES[0],
        name=name,
        city_slug="tsukuba",
        category_slug="sports",
        address=_address(row.get("所在地")),
        summary=_sentences(summary, None if about_booking else rest),
        hours_text=hours_text,
        reservation_text=_sentences(f"申込先：{applicant}" if applicant else None, about_booking),
        is_free=True if free else None,
    )


def _gymnasium(row: Row) -> PlaceRecord | None:
    return _sports("gymnasium", row, _text(row["施設名"]) or "", _joined(row.get("施設の内容")))


def _tennis(row: Row) -> PlaceRecord | None:
    name = _text(row["施設名"]) or ""
    summary = _facts(
        ("コート", _joined(row.get("コート"))), ("面数", _joined(row.get("面数"))), ("照明", _joined(row.get("照明")))
    )
    return _sports("tennis", row, name if "テニス" in name else f"{name} テニスコート", summary)


def _ground(row: Row) -> PlaceRecord | None:
    name = _text(row["施設名"]) or ""
    contents = _slashed(row.get("施設の内容"))
    if contents is None:
        return None
    named = any(word in name for word in GROUND_WORDS) or "、" in contents or len(contents) > SHORT_CONTENTS
    lighting = _slashed(row.get("照明"))
    summary = f"{contents}。照明：{lighting}" if lighting else contents
    return _sports("ground", row, name if named else f"{name} {contents}", summary)


def _pool(row: Row) -> PlaceRecord | None:
    name = _text(row["施設名"]) or ""
    return _sports(
        "pool",
        row,
        name if "プール" in name else f"{name} プール",
        _joined(row.get("施設の内容")),
        hours_text=_joined(row.get("期間")),
    )


def _jidokan(row: Row) -> PlaceRecord | None:
    name = _text(row["児童館名"]) or ""
    page = unicodedata.normalize("NFKC", str(row.get("ホームページ") or "")).strip()
    latitude, longitude = _position(row.get("緯度(世界測地系)"), row.get("経度(世界測地系)"))
    return PlaceRecord(
        kind="facility",
        external_key=f"jidokan:{name}",
        source_url=PAGES[1],
        name=name,
        city_slug="tsukuba",
        category_slug="childcare",
        address=_address(row.get("住所"), city=False),
        official_url=page if page and page.startswith("http") else None,
        latitude=latitude,
        longitude=longitude,
    )


def _childcare(row: Row) -> PlaceRecord | None:
    kind = _text(row.get("種別"))
    if kind != "地域子育て支援拠点":
        return None
    name = _text(row["名称"]) or ""
    latitude, longitude = _position(row.get("緯度"), row.get("経度"))
    hours = " ".join(part for part in (_first_line(row.get("実施日")), _first_line(row.get("実施時間"))) if part)
    return PlaceRecord(
        kind="facility",
        external_key=f"childcare:{name}",
        source_url=PAGES[2],
        name=name,
        city_slug="tsukuba",
        category_slug="childcare",
        summary=_sentences(kind, _joined(row.get("方書"))),
        hours_text=hours or None,
        address=_address(row.get("住所")),
        latitude=latitude,
        longitude=longitude,
    )


@dataclass(frozen=True)
class Dataset:
    key: str
    page: str
    file: re.Pattern[str]
    name: str
    needs: frozenset[str]
    build: Callable[[Row], PlaceRecord | None]


DATASETS = (
    Dataset(
        "gymnasium", PAGES[0], re.compile(r"/gymnasium"), "施設名", frozenset({"所在地", "施設の内容"}), _gymnasium
    ),
    Dataset("tennis", PAGES[0], re.compile(r"/tennis"), "施設名", frozenset({"所在地", "コート", "面数"}), _tennis),
    Dataset("ground", PAGES[0], re.compile(r"/ground"), "施設名", frozenset({"所在地", "施設の内容"}), _ground),
    Dataset("pool", PAGES[0], re.compile(r"/swimmingpool"), "施設名", frozenset({"所在地", "期間"}), _pool),
    Dataset("jidokan", PAGES[1], re.compile(r"/jidokan"), "児童館名", frozenset({"住所"}), _jidokan),
    Dataset("childcare", PAGES[2], re.compile(r"/chiikikosodate"), "名称", frozenset({"種別", "住所"}), _childcare),
)


def dataset_for(url: str) -> Dataset | None:
    return next((d for d in DATASETS if d.file.search(url)), None)


def parse_tsukuba_facilities(body: bytes, key: str) -> list[PlaceRecord]:
    dataset = next(d for d in DATASETS if d.key == key)
    sheet = openpyxl.load_workbook(io.BytesIO(body), read_only=True, data_only=True).worksheets[0]
    rows = list(sheet.iter_rows(values_only=True))
    for index, header in enumerate(rows):
        labels = [_text(cell) for cell in header]
        if dataset.name not in labels:
            continue
        missing = dataset.needs - {label for label in labels if label}
        if missing:
            break
        records: list[PlaceRecord] = []
        for row in rows[index + 1 :]:
            values = {label: row[i] for i, label in enumerate(labels) if label and i < len(row)}
            if _text(values.get(dataset.name)) is None:
                continue
            record = dataset.build(values)
            if record is not None:
                records.append(record)
        return records
    raise PermanentExtractError(f"つくば市の施設の表（{key}）に、要る列が見つからない")


def spreadsheet_urls(html: str) -> list[str]:
    links = re.findall(r'<a[^>]*href="([^"]+\.xlsx)"', html, flags=re.I)
    return list(dict.fromkeys(urljoin(f"{SITE}/", link) for link in links))


@dataclass(frozen=True)
class TsukubaFacilitiesAdapter:
    spec: SourceSpec

    def fetch(self, fetcher: PoliteFetcher) -> Sequence[FetchResult]:
        documents: list[FetchResult] = []
        for page in PAGES:
            urls = spreadsheet_urls(fetcher.get(page).body.decode("utf-8", "replace"))
            for dataset in (d for d in DATASETS if d.page == page):
                url = next((u for u in urls if dataset.file.search(u)), None)
                if url is None:
                    raise LookupError(f"つくば市の施設のExcel（{dataset.key}）が、ページに見つからない: {page}")
                documents.append(fetcher.get(url))
        return documents

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        dataset = dataset_for(document.url)
        if dataset is None:
            raise PermanentExtractError(f"つくば市の施設の表ではない: {document.url}")
        return parse_tsukuba_facilities(document.body, dataset.key)


TSUKUBA_FACILITIES = TsukubaFacilitiesAdapter(
    spec=SourceSpec(
        slug="tsukuba-facilities",
        name="つくば市 スポーツ施設・児童館・地域子育て支援拠点一覧",
        url=PAGES[0],
        fetch_method="xlsx",
        license="CC BY 4.0",
        attribution="つくば市「スポーツ施設」「つくば市立児童館一覧」「地域子育て支援拠点一覧」",
        commercial_use="allowed",
        permission_required=False,
        fetch_interval=timedelta(days=7),
        open_data=True,
        notes="体育館、テニスコート、グラウンド、プール、児童館、地域子育て支援拠点のExcelを使う。電話番号と出張子育て広場は使わない",
    )
)
