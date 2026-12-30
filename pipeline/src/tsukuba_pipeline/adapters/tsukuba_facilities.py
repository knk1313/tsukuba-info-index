import base64
import io
import json
import re
import unicodedata
from collections.abc import Callable, Sequence
from dataclasses import dataclass, replace
from datetime import timedelta
from urllib.parse import urljoin

import openpyxl
from bs4 import BeautifulSoup

from tsukuba_pipeline.adapters.base import ExtractContext, PermanentExtractError, SourceSpec
from tsukuba_pipeline.adapters.park_positions import park_positions, with_positions
from tsukuba_pipeline.adapters.sports_hours import sports_hours, with_checked_hours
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
CONTENTS_ON_THE_PAGE = {"大池公園": "野球場"}
THE_PLACE_ITSELF = "同"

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
    if applicant == THE_PLACE_ITSELF:
        applicant = _joined(row["施設名"])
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
    contents = _slashed(row.get("施設の内容")) or CONTENTS_ON_THE_PAGE.get(name)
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


HOURS_HEADING = "利用可能時間"
CLOSED_HEADING = "休館日"
OTHER_CENTERS = "上記以外の児童館"
WEEKDAYS = "月曜日から金曜日"
EARLY_OPENING = "学校休業日(臨時休業日を除く。)は、"
NEW_YEAR_DAYS = "年末年始（12月29日〜1月3日）。ほかの休みは各館に確認"
NEW_YEAR_NOTICE = (
    "児童館 12月29日（火曜日）から1月3日（日曜日）まで休み（https://www.city.tsukuba.lg.jp/information/26979.html）"
)
CHILDCARE_USERS = "つくば市に住む0歳〜就学前の子と保護者、妊娠中の人"
CHILDCARE_USERS_NOTICE = f"つくば市に在住の0歳から就学前のお子さんとその保護者、妊娠中の方（{PAGES[2]}）"
CLOSED_DAY = r"(?:第\d)?[月火水木金土日]曜日(?:\(第\d[月火水木金土日]曜日を除く\))?|祝日|年末年始等?"
CLOCK = r"(?:正午|午[前後]\d{1,2}時(?:\d{1,2}分)?)"


def _section(soup: BeautifulSoup, heading: str) -> list[str]:
    title = next((h for h in soup.find_all("h3") if h.get_text(strip=True) == heading), None)
    block = title.find_next_sibling("div") if title else None
    if block is None:
        return []
    items = [item for item in block.find_all(["p", "li"]) if not item.find(["p", "li"])]
    lines = (unicodedata.normalize("NFKC", item.get_text(" ", strip=True)) for item in items)
    return [line for line in lines if line]


def jidokan_document(html: str, workbook: bytes) -> bytes:
    soup = BeautifulSoup(html, "lxml")
    document = {
        "hours": _section(soup, HOURS_HEADING),
        "closed": _section(soup, CLOSED_HEADING),
        "workbook": base64.b64encode(workbook).decode("ascii"),
    }
    return json.dumps(document, ensure_ascii=False).encode()


def _clock(text: str) -> str:
    if text == "正午":
        return "12:00"
    hour, minute = int(re.findall(r"\d+", text)[0]), int((re.findall(r"(\d+)分", text) or ["0"])[0])
    if hour > 12 or minute > 59:
        raise ValueError(f"児童館の利用時間の時刻が正しくない: {text}")
    return f"{hour % 12 + (12 if text.startswith('午後') else 0)}:{minute:02d}"


def _by_center(lines: list[str]) -> dict[str, list[str]]:
    groups: dict[str, list[str]] = {}
    current: list[str] | None = None
    if lines and lines[-1].startswith("詳細は"):
        lines = lines[:-1]
    for line in lines:
        if line[0] in "〇○":
            current = []
            names = [name.strip() for name in line[1:].split("・")]
            if len({*groups, *names}) != len(groups) + len(names):
                raise ValueError(f"児童館のページに、同じ館の行が2つある: {line}")
            groups.update(dict.fromkeys(names, current))
        elif current is None:
            raise ValueError(f"児童館のページの、館の名前の行を読み取れない: {line}")
        else:
            current.append(line)
    if OTHER_CENTERS not in groups or not all(groups.values()):
        raise ValueError("児童館のページから、館ごとの時間か休館日を読み取れない")
    return groups


def _center_hours(lines: list[str]) -> str:
    parts: list[str] = []
    days: list[str] = []
    for line in lines:
        span = re.fullmatch(rf"(.+?):({CLOCK})から({CLOCK})", line)
        early = re.fullmatch(rf".*{re.escape(EARLY_OPENING)}({CLOCK})から開館しています。", line)
        if span and span[1] not in days:
            days.append(span[1])
            parts.append(f"{span[1].replace('から', '〜')} {_clock(span[2])}〜{_clock(span[3])}")
        elif early and days and days[-1] == WEEKDAYS:
            parts[-1] += f"（学校休業日は{_clock(early[1])}から。臨時休業日を除く）"
        else:
            raise ValueError(f"児童館の利用時間を読み取れない: {line}")
    return "、".join(parts)


def _center_closed_days(lines: list[str]) -> str:
    for line in lines:
        if not all(re.fullmatch(CLOSED_DAY, day) for day in line.split("・")):
            raise ValueError(f"児童館の休館日を読み取れない: {line}")
    text = "、".join(lines).replace("(", "（").replace(")", "）")
    dated, replaced = re.subn("年末年始等?$", NEW_YEAR_DAYS, text)
    if not replaced:
        raise ValueError(f"児童館の休館日の終わりに、年末年始がない: {text}")
    return dated


def parse_jidokan(body: bytes) -> list[PlaceRecord]:
    document = json.loads(body)
    records = parse_tsukuba_facilities(base64.b64decode(document["workbook"]), "jidokan")
    hours, closed = _by_center(document["hours"]), _by_center(document["closed"])
    names = {record.name: record.name.split("(")[0] for record in records}
    unknown = (set(hours) | set(closed)) - {OTHER_CENTERS} - set(names.values())
    if unknown or set(hours) != set(closed):
        raise ValueError(f"児童館のページの館の名前が、一覧の表と合わない: {sorted(unknown)}")
    return [
        record.model_copy(
            update={
                "hours_text": _center_hours(hours.get(names[record.name], hours[OTHER_CENTERS])),
                "closed_days_text": _center_closed_days(closed.get(names[record.name], closed[OTHER_CENTERS])),
                "evidence": {**record.evidence, "closed_days_text": NEW_YEAR_NOTICE},
            }
        )
        for record in records
    ]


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
        conditions_text=CHILDCARE_USERS,
        evidence={"conditions_text": CHILDCARE_USERS_NOTICE},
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
    raise LookupError(f"つくば市の施設の表（{key}）に、要る列が見つからない")


def spreadsheet_urls(html: str) -> list[str]:
    links = re.findall(r'<a[^>]*href="([^"]+\.xlsx)"', html, flags=re.I)
    return list(dict.fromkeys(urljoin(f"{SITE}/", link) for link in links))


@dataclass(frozen=True)
class TsukubaFacilitiesAdapter:
    spec: SourceSpec

    def fetch(self, fetcher: PoliteFetcher) -> Sequence[FetchResult]:
        documents: list[FetchResult] = []
        for page in PAGES:
            html = fetcher.get(page).body.decode("utf-8", "replace")
            urls = spreadsheet_urls(html)
            for dataset in (d for d in DATASETS if d.page == page):
                url = next((u for u in urls if dataset.file.search(u)), None)
                if url is None:
                    raise LookupError(f"つくば市の施設のExcel（{dataset.key}）が、ページに見つからない: {page}")
                document = fetcher.get(url)
                if dataset.key == "jidokan":
                    body = jidokan_document(html, document.body)
                    document = replace(document, content_type="application/json", body=body)
                documents.append(document)
        return documents

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        dataset = dataset_for(document.url)
        if dataset is None:
            raise PermanentExtractError(f"つくば市の施設の表ではない: {document.url}")
        if dataset.key == "jidokan":
            records = parse_jidokan(document.body)
        else:
            records = parse_tsukuba_facilities(document.body, dataset.key)
        checked = with_checked_hours(records, sports_hours("tsukuba", f"{dataset.key}:"))
        positions = [p for p in park_positions(self.spec.slug) if p.name.startswith(f"{dataset.key}:")]
        return with_positions(checked, positions, by="external_key")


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
        notes="体育館、テニスコート、グラウンド、プール、児童館、地域子育て支援拠点のExcelを使う。児童館の利用時間と休館日は、児童館のページの文章から読む。年末年始の日付は、市のお知らせで確かめて書く。スポーツ施設の利用時間、休み、料金、予約と、地域子育て支援拠点の休みは、市と各施設のページで確かめてsports_hours.jsonに手で入れる。住所から位置を付けられない施設の位置はpark_positions.jsonに手で入れる。電話番号と出張子育て広場は使わない",
    )
)
