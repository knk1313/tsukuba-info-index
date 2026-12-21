import io
import re
import unicodedata
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import timedelta
from urllib.parse import urljoin

import openpyxl

from tsukuba_pipeline.adapters.base import ExtractContext, SourceSpec
from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.records import PlaceRecord, Record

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
    return re.sub(r"[ \t]+", " ", plain).strip() or None


def _joined(value: object, separator: str = "、") -> str | None:
    text = _text(value)
    if text is None:
        return None
    return separator.join(part.strip() for part in re.split(r"\s*\n\s*", text) if part.strip()) or None


def _slashed(value: object) -> str | None:
    text = _joined(value)
    return re.sub(r"\s*/\s*", "・", text) if text else None


def _address(value: object, prefix: str = "") -> str | None:
    text = _joined(value, " ")
    if text is None:
        return None
    text = f"{prefix}{text}"
    return f"茨城県{text}" if text.startswith("つくば市") and re.search(r"\d", text) else None


def _number(value: object) -> float | None:
    try:
        return float(str(value))
    except (TypeError, ValueError):
        return None


def _facts(*pairs: tuple[str, str | None]) -> str | None:
    return "。".join(f"{label}：{value}" for label, value in pairs if value) or None


def _sports(key: str, row: Row, name: str, **fields: object) -> PlaceRecord:
    remark = _joined(row.get("備考"))
    applicant = _joined(row.get("利用申込先"))
    return PlaceRecord(
        kind="facility",
        external_key=f"{key}:{_text(row['施設名'])}",
        source_url=PAGES[0],
        name=name,
        city_slug="tsukuba",
        category_slug="sports",
        address=_address(row.get("所在地")),
        reservation_text=f"申込先：{applicant}" if applicant else None,
        conditions_text=None if remark == "無料" else remark,
        is_free=True if remark == "無料" else None,
        **fields,
    )


def _gymnasium(row: Row) -> PlaceRecord | None:
    return _sports("gymnasium", row, _text(row["施設名"]) or "", summary=_joined(row.get("施設の内容")))


def _tennis(row: Row) -> PlaceRecord | None:
    name = _text(row["施設名"]) or ""
    summary = _facts(
        ("コート", _joined(row.get("コート"))), ("面数", _joined(row.get("面数"))), ("照明", _joined(row.get("照明")))
    )
    return _sports("tennis", row, name if "テニス" in name else f"{name} テニスコート", summary=summary)


def _ground(row: Row) -> PlaceRecord | None:
    name = _text(row["施設名"]) or ""
    contents = _slashed(row.get("施設の内容"))
    if contents is None:
        return None
    named = any(word in name for word in GROUND_WORDS) or "、" in contents or len(contents) > SHORT_CONTENTS
    lighting = _slashed(row.get("照明"))
    summary = f"{contents}。照明：{lighting}" if lighting else contents
    return _sports("ground", row, name if named else f"{name} {contents}", summary=summary)


def _pool(row: Row) -> PlaceRecord | None:
    name = _text(row["施設名"]) or ""
    season = _joined(row.get("期間"))
    return _sports(
        "pool",
        row,
        name if "プール" in name else f"{name} プール",
        summary=_joined(row.get("施設の内容")),
        hours_text=f"期間：{season}" if season else None,
    )


def _jidokan(row: Row) -> PlaceRecord | None:
    name = _text(row["児童館名"]) or ""
    page = _text(row.get("ホームページ"))
    return PlaceRecord(
        kind="facility",
        external_key=f"jidokan:{name}",
        source_url=PAGES[1],
        name=name,
        city_slug="tsukuba",
        category_slug="other",
        address=_address(row.get("住所"), "つくば市"),
        official_url=page if page and page.startswith("http") else None,
        latitude=_number(row.get("緯度(世界測地系)")),
        longitude=_number(row.get("経度(世界測地系)")),
    )


def _childcare(row: Row) -> PlaceRecord | None:
    kind = _text(row.get("種別"))
    if kind != "地域子育て支援拠点":
        return None
    name = _text(row["名称"]) or ""
    inside = _joined(row.get("方書"))
    hours = " ".join(part for part in (_joined(row.get("実施日"), " "), _joined(row.get("実施時間"), " ")) if part)
    return PlaceRecord(
        kind="facility",
        external_key=f"childcare:{name}",
        source_url=PAGES[2],
        name=name,
        city_slug="tsukuba",
        category_slug="other",
        summary="。".join(part for part in (kind, inside) if part),
        hours_text=hours or None,
        address=_address(row.get("住所")),
        latitude=_number(row.get("緯度")),
        longitude=_number(row.get("経度")),
    )


SHEETS: tuple[tuple[str, frozenset[str], Callable[[Row], PlaceRecord | None]], ...] = (
    ("児童館名", frozenset({"児童館名", "住所"}), _jidokan),
    ("名称", frozenset({"種別", "名称", "実施日"}), _childcare),
    ("施設名", frozenset({"施設名", "面数"}), _tennis),
    ("施設名", frozenset({"施設名", "期間"}), _pool),
    ("施設名", frozenset({"施設名", "施設の内容", "照明"}), _ground),
    ("施設名", frozenset({"施設名", "施設の内容"}), _gymnasium),
)


def parse_tsukuba_facilities(body: bytes) -> list[PlaceRecord]:
    sheet = openpyxl.load_workbook(io.BytesIO(body), read_only=True, data_only=True).worksheets[0]
    rows = list(sheet.iter_rows(values_only=True))
    for index, header in enumerate(rows):
        labels = [_text(cell) for cell in header]
        match = next((s for s in SHEETS if s[1] <= {label for label in labels if label}), None)
        if match is None:
            continue
        name_label, _, build = match
        records: list[PlaceRecord] = []
        for row in rows[index + 1 :]:
            values = {label: row[i] for i, label in enumerate(labels) if label and i < len(row)}
            if _text(values.get(name_label)) is None:
                continue
            record = build(values)
            if record is not None:
                records.append(record)
        return records
    return []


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
            if not urls:
                raise LookupError(f"つくば市の施設のExcelが、ページに見つからない: {page}")
            documents.extend(fetcher.get(url) for url in urls)
        return documents

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        return parse_tsukuba_facilities(document.body)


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
