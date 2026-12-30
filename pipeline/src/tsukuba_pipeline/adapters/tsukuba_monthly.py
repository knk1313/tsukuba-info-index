import base64
import hashlib
import io
import json
import logging
import re
import unicodedata
from collections.abc import Sequence
from dataclasses import dataclass, replace
from datetime import date, datetime, time, timedelta
from itertools import pairwise
from typing import Any
from urllib.parse import urljoin

import openpyxl

from tsukuba_pipeline.adapters.ai_events import led_elsewhere
from tsukuba_pipeline.adapters.base import ExtractContext, SourceSpec
from tsukuba_pipeline.adapters.event_pages import PageFacts, page_facts, read_pages, with_facts
from tsukuba_pipeline.adapters.events import Slot, japan_today, separate_slots, sessions, upcoming
from tsukuba_pipeline.adapters.tsukuba_library import (
    LIBRARY_EVENTS_URL,
    Program,
    at_library,
    library_programs,
    with_library_program,
    with_library_sessions,
)
from tsukuba_pipeline.event_status import status_in_title, without_status
from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.records import EventRecord, Record

log = logging.getLogger(__name__)

SITE = "https://www.city.tsukuba.lg.jp"
INDEX_URL = f"{SITE}/mayor/kishakaiken/index.html"
PAGES_TO_TRY = 3
YEARS_TO_TRY = 2

_DASH = r"[-‐‑–—―−ー~〜]"
_TIME = re.compile(rf"(\d{{1,2}}):(\d{{2}})(?:\s*{_DASH}\s*(\d{{1,2}}):(\d{{2}}))?")
_NOT_THE_START = re.compile(
    rf"(?:受付|開場|集合)\D{{0,4}}{_TIME.pattern}|"
    rf"{_TIME.pattern}\s*(?:から|より)?\s*(?:受付|開場|集合|頃|ごろ)"
)
_BEFORE_AN_END = re.compile(rf"(?:(?<![ァ-ヶ]){_DASH}|(?:終了|閉)\D{{0,4}})\s*$")
_AFTER_AN_END = re.compile(r"\s*(?:まで|迄|終了|閉)")
_DOORS = re.compile(r"\(各?(?:回|公演|上映)?\d+分前(?:に)?開場\)")
_SESSION_WORDS = re.compile(r"(?:第\d+[回部]|開演|(?:上映)?開始|[\s,、・/])*")
_UNTIL = rf"(?:\s*{_DASH}\s*(?:\d{{1,2}}/)?\d{{1,2}})?"
_DAYS = re.compile(rf"(?P<month>\d{{1,2}})/(?P<days>\d{{1,2}}{_UNTIL}(?:\s*[,、・]\s*\d{{1,2}}(?![/\d]){_UNTIL})*)")
_SPAN = re.compile(rf"(?P<day>\d{{1,2}})(?:\s*{_DASH}\s*(?:(?P<end_month>\d{{1,2}})/)?(?P<end_day>\d{{1,2}}))?")
_WEEKDAYS = re.compile(r"\([月火水木金土日祝休・]+\)|\d{4}/(?=\d{1,2}/\d)")
_NOISE = re.compile(rf"\(\d+\)|{_WEEKDAYS.pattern}")
_NUMBER = re.compile(r"\((\d+)\)")
_CIRCLED = re.compile(r"[\u2460-\u2473\u3251-\u325f\u32b1-\u32bf]")
_AS_OF = re.compile(r"(\d{4})年(\d{1,2})月(\d{1,2})日現在")
_REIWA_YEAR = re.compile(r"令和(\d+)年")
_EXCEL_EPOCH = date(1899, 12, 30)
COLUMNS = {
    "name": "イベント等の名称",
    "first": "実施日初日",
    "days": "実施日",
    "venue": "場所",
    "organizer": "問い合わせ先",
    "page": "ページURL",
}


def _plain(value: object) -> str:
    return unicodedata.normalize("NFKC", _CIRCLED.sub(" ", str(value))) if value is not None else ""


def _one_line(value: object) -> str | None:
    text = re.sub(r"\s+", " ", _plain(value)).strip()
    return text or None


def _day(year: int, month: int, day: int) -> date | None:
    try:
        return date(year, month, day)
    except ValueError:
        return None


def _near(month: int, day: int, anchor: date) -> date | None:
    candidates = [d for d in (_day(year, month, day) for year in (anchor.year - 1, anchor.year, anchor.year + 1)) if d]
    return min(candidates, key=lambda d: abs((d - anchor).days)) if candidates else None


def _period(month: int, day: int, end_month: int, end_day: int, as_of: date) -> tuple[date, date] | None:
    periods = []
    for year in (as_of.year - 1, as_of.year, as_of.year + 1):
        begin = _day(year, month, day)
        end = _day(year, end_month, end_day)
        if begin and end and end < begin:
            end = _day(year + 1, end_month, end_day)
        if begin and end:
            periods.append((begin, end))
    if not periods:
        return None
    return min(periods, key=lambda p: max((p[0] - as_of).days, (as_of - p[1]).days, 0))


def _clock(hour: str, minute: str) -> time | None:
    return time(int(hour), int(minute)) if int(hour) < 24 and int(minute) < 60 else None


def _only_an_end(text: str, found: re.Match[str]) -> bool:
    before, after = text[: found.start()], text[found.end() :]
    return found[3] is None and bool(_BEFORE_AN_END.search(before) or _AFTER_AN_END.match(after))


def _may_be_one_range(text: str, first: re.Match[str], second: re.Match[str]) -> bool:
    return not text[first.end() : second.start()].strip() and None in (first[3], second[3])


def _times(cell: str) -> list[Slot]:
    plain = _DOORS.sub(" ", _plain(cell))
    times = list(_TIME.finditer(plain))
    if not times or _NOT_THE_START.search(plain) or any(_only_an_end(plain, found) for found in times):
        return []
    if any(_may_be_one_range(plain, first, second) for first, second in pairwise(times)):
        return []
    return [
        (_clock(h, m), _clock(end_h, end_m) if end_h else None) for h, m, end_h, end_m in (t.groups() for t in times)
    ]


def _only_sessions(cell: str) -> bool:
    words = _DAYS.sub(" ", _WEEKDAYS.sub(" ", _TIME.sub(" ", _DOORS.sub(" ", _plain(cell)))))
    return not _CIRCLED.search(cell) and bool(_SESSION_WORDS.fullmatch(words))


def _slots(cell: str, spans: list[tuple[date, date]]) -> list[Slot]:
    slots = _times(cell)
    if len(slots) == 1:
        return slots if slots[0][0] else []
    one_day = len(spans) == 1 and spans[0][0] == spans[0][1]
    return separate_slots(slots) if one_day and _only_sessions(cell) else []


def _times_below_all_days(cell: object) -> list[Slot]:
    text = str(cell)
    times = _TIME.split(_plain(cell), maxsplit=1)
    below = times[-1] if len(times) > 1 else ""
    if _DAYS.search(_WEEKDAYS.sub(" ", _TIME.sub(" ", below))) or not _only_sessions(text):
        return []
    return separate_slots(_times(text))


def _numbered(text: str) -> dict[int, str]:
    before, *parts = _NUMBER.split(text)
    numbers = [int(number) for number in parts[::2]]
    in_order = not before.strip() and numbers == list(range(1, len(numbers) + 1))
    return dict(zip(numbers, parts[1::2], strict=True)) if in_order else {}


def _venue_ahead(cell: object, venue: str | None, as_of: date, today: date) -> str | None:
    places = {number: name.strip() for number, name in _numbered(venue or "").items()}
    days = _numbered(_plain(cell))
    if len(places) < 2 or places.keys() != days.keys() or not all(places.values()):
        return venue
    spans = {number: event_days(text, as_of)[0] for number, text in days.items()}
    named = {number: _DAYS.split(text, maxsplit=1)[0].strip(" \n:") for number, text in days.items()}
    if not all(spans.values()) or any(name not in ("", places[number]) for number, name in named.items()):
        return venue
    ahead = [number for number, found in spans.items() if any(end >= today for _, end in found)]
    return places[ahead[0]] if len(ahead) == 1 else venue


def event_days(cell: object, as_of: date) -> tuple[list[tuple[date, date]], list[Slot]]:
    plain = _plain(cell)
    spans: set[tuple[date, date]] = set()
    for match in _DAYS.finditer(_NOISE.sub(" ", _TIME.sub(" ", plain))):
        month, anchor = int(match["month"]), as_of
        for span in _SPAN.finditer(match["days"]):
            day = int(span["day"])
            begin = _near(month, day, anchor)
            if begin is None:
                continue
            period = None
            if span["end_day"]:
                end_month, end_day = int(span["end_month"] or month), int(span["end_day"])
                backwards = span["end_month"] is None and end_day < day
                period = None if backwards else _period(month, day, end_month, end_day, anchor)
            spans.add(period or (begin, begin))
            anchor = (period or (begin, begin))[1]
            month = anchor.month
    return sorted(spans), _slots(str(cell), sorted(spans))


def _first_day(value: object, as_of: date) -> date | None:
    if isinstance(value, datetime):
        value = value.date()
    elif isinstance(value, int | float) and not isinstance(value, bool):
        value = _EXCEL_EPOCH + timedelta(days=int(value))
    return _near(value.month, value.day, as_of) if isinstance(value, date) else None


def _as_of(rows: list[tuple], today: date) -> date:
    for row in rows[:5]:
        for cell in row:
            match = _AS_OF.search(_plain(cell))
            if match:
                return date(*(int(part) for part in match.groups()))
    return today


def _columns(header: tuple) -> dict[str, int]:
    names = [_one_line(cell) for cell in header]
    return {key: names.index(label) for key, label in COLUMNS.items() if label in names}


def _page_url(value: object) -> str | None:
    text = _one_line(value)
    if not text or " " in text:
        return None
    if text.startswith("www."):
        return f"https://{text}"
    return text if text.startswith(("http://", "https://")) else None


def parse_tsukuba_monthly(body: bytes, today: date, programs: Sequence[Program] | None = None) -> list[EventRecord]:
    sheet = openpyxl.load_workbook(io.BytesIO(body), read_only=True, data_only=True).worksheets[0]
    rows = list(sheet.iter_rows(values_only=True))
    header = next((i for i, row in enumerate(rows) if row and COLUMNS["name"] in [_one_line(c) for c in row]), None)
    if header is None:
        return []
    columns = _columns(rows[header])
    as_of = _as_of(rows, today)
    records: list[EventRecord] = []
    keys: set[str] = set()
    for row in rows[header + 1 :]:
        cell = {key: row[index] if index < len(row) else None for key, index in columns.items()}
        name = _one_line(cell.get("name"))
        if not name:
            continue
        spans, slots = event_days(cell.get("days"), as_of)
        if not spans:
            first = _first_day(cell.get("first"), as_of)
            spans, slots = ([(first, first)] if first else []), []
        if not spans:
            continue
        future = upcoming(sessions(spans, slots), today)
        if not future:
            continue
        venue = _one_line(cell.get("venue"))
        page = _page_url(cell.get("page"))
        identity = f"{without_status(name)}|{spans[0][0].isoformat()}"
        key = hashlib.sha1(identity.encode()).hexdigest()[:16]
        if key in keys:
            key = hashlib.sha1(f"{identity}|{venue}".encode()).hexdigest()[:16]
        keys.add(key)
        record = EventRecord(
            external_key=key,
            source_url=page or INDEX_URL,
            name=name,
            event_status=status_in_title(name) or "unknown",
            city_slug="tsukuba",
            occurrences=future,
            venue_name=_venue_ahead(cell.get("days"), venue, as_of, today),
            organizer_name=_one_line(cell.get("organizer")),
            official_url=page,
        )
        listed = [] if slots or page else _times_below_all_days(cell.get("days"))
        records.append(with_library_sessions(record, listed, programs))
    return records


def _links(html: str) -> list[tuple[str, str]]:
    return [
        (urljoin(INDEX_URL, href), re.sub(r"<[^>]+>", "", text))
        for href, text in re.findall(r'<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>', html, flags=re.S)
    ]


def year_index_urls(html: str) -> list[str]:
    years: dict[int, str] = {}
    for url, text in _links(html):
        match = _REIWA_YEAR.search(unicodedata.normalize("NFKC", text))
        if match and re.search(r"/mayor/kishakaiken/[^/]+/index\.html$", url):
            years.setdefault(int(match.group(1)), url)
    return [years[year] for year in sorted(years, reverse=True)]


def latest_pages(html: str) -> list[str]:
    pages = {int(page): folder for folder, page in re.findall(r"/mayor/kishakaiken/([^/\"]+)/(\d+)\.html", html)}
    return [f"{SITE}/mayor/kishakaiken/{pages[page]}/{page}.html" for page in sorted(pages, reverse=True)]


def spreadsheet_url(html: str) -> str | None:
    for url, text in _links(html):
        if url.lower().endswith(".xlsx") and "イベント情報" in text:
            return url
    return None


def _library(fetcher: PoliteFetcher) -> list[Program] | None:
    try:
        document = fetcher.get(LIBRARY_EVENTS_URL)
        return None if led_elsewhere(document) else library_programs(document.body)
    except Exception as error:
        log.warning("skip %s: %r", LIBRARY_EVENTS_URL, error)
        return None


def _with_official_facts(record: EventRecord, content: dict[str, Any]) -> EventRecord:
    if record.official_url:
        return with_facts(record, (content["pages"][record.official_url] or {}).get(record.name))
    return with_library_program(record, content["library"])


@dataclass(frozen=True)
class TsukubaMonthlyAdapter:
    spec: SourceSpec

    def sheet(self, fetcher: PoliteFetcher) -> FetchResult:
        def text(url: str) -> str:
            return fetcher.get(url).body.decode("utf-8", "replace")

        tried = 0
        for year_index in year_index_urls(text(INDEX_URL))[:YEARS_TO_TRY]:
            for page in latest_pages(text(year_index)):
                if tried == PAGES_TO_TRY:
                    break
                tried += 1
                url = spreadsheet_url(text(page))
                if url:
                    return fetcher.get(url)
        raise LookupError("つくば市イベント情報のExcelが、定例記者会見のページに見つからない")

    def fetch(self, fetcher: PoliteFetcher) -> Sequence[FetchResult]:
        sheet = self.sheet(fetcher)
        records = parse_tsukuba_monthly(sheet.body, japan_today())
        names: dict[str, set[str]] = {}
        for record in records:
            if record.official_url:
                names.setdefault(record.official_url, set()).add(record.name)

        def read(url: str, html: bytes) -> dict[str, PageFacts]:
            return {name: page_facts(html, name) for name in names[url]}

        content = {
            "sheet": base64.b64encode(sheet.body).decode(),
            "pages": read_pages(fetcher, sorted(names), SITE, read),
            "library": _library(fetcher) if any(at_library(record) for record in records) else [],
        }
        body = json.dumps(content, ensure_ascii=False, sort_keys=True).encode()
        return [replace(sheet, content_type="application/json", body=body)]

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        content = json.loads(document.body)
        records = parse_tsukuba_monthly(base64.b64decode(content["sheet"]), context.today, content["library"])
        return [_with_official_facts(record, content) for record in records]


TSUKUBA_MONTHLY = TsukubaMonthlyAdapter(
    spec=SourceSpec(
        slug="tsukuba-monthly-events",
        name="つくば市イベント情報",
        url=INDEX_URL,
        fetch_method="xlsx",
        license="CC BY 4.0",
        attribution="つくば市「つくば市イベント情報」",
        commercial_use="allowed",
        permission_required=False,
        fetch_interval=timedelta(days=1),
        open_data=True,
        notes="定例記者会見のページに毎月載るExcelの、名称、実施日、場所、問い合わせ先、ページのURLを使う。電話番号は使わない。市の公式ページと図書館のイベント情報からは、対象と料金、定期の催しの時間だけを使う",
    )
)
