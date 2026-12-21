import hashlib
import io
import re
import unicodedata
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from urllib.parse import urljoin

import openpyxl

from tsukuba_pipeline.adapters.base import ExtractContext, SourceSpec
from tsukuba_pipeline.adapters.events import upcoming
from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.records import EventRecord, Occurrence, Record

SITE = "https://www.city.tsukuba.lg.jp"
INDEX_URL = f"{SITE}/mayor/kishakaiken/index.html"
PAGES_TO_TRY = 3

_DASH = r"[-‐‑–—―ー~〜]"
_TIME = re.compile(rf"(\d{{1,2}}):(\d{{2}})(?:\s*{_DASH}\s*(\d{{1,2}}):(\d{{2}}))?")
_DAYS = re.compile(
    rf"(?P<month>\d{{1,2}})/(?P<day>\d{{1,2}})"
    rf"(?:\s*{_DASH}\s*(?:(?P<end_month>\d{{1,2}})/)?(?P<end_day>\d{{1,2}}))?"
    r"(?P<more>(?:\s*[,、]\s*\d{1,2}(?![/\d]))*)"
)
_PART_NUMBER = re.compile(r"\(\d+\)")
_AS_OF = re.compile(r"(\d{4})年(\d{1,2})月(\d{1,2})日現在")
_EXCEL_EPOCH = date(1899, 12, 30)


def _plain(value: object) -> str:
    return unicodedata.normalize("NFKC", str(value)) if value is not None else ""


def _one_line(value: object) -> str | None:
    text = re.sub(r"\s+", " ", _plain(value)).strip()
    return text or None


def _near(month: int, day: int, anchor: date) -> date | None:
    candidates = []
    for year in (anchor.year - 1, anchor.year, anchor.year + 1):
        try:
            candidates.append(date(year, month, day))
        except ValueError:
            continue
    return min(candidates, key=lambda d: abs((d - anchor).days)) if candidates else None


def _clock(hour: str, minute: str) -> time | None:
    return time(int(hour), int(minute)) if int(hour) < 24 and int(minute) < 60 else None


def event_days(text: str, as_of: date) -> tuple[list[tuple[date, date]], time | None, time | None]:
    plain = _plain(text)
    times = list(_TIME.finditer(plain))
    start_time = end_time = None
    if len(times) == 1:
        hour, minute, end_hour, end_minute = times[0].groups()
        start_time = _clock(hour, minute)
        end_time = _clock(end_hour, end_minute) if end_hour else None
    spans: set[tuple[date, date]] = set()
    for match in _DAYS.finditer(_PART_NUMBER.sub(" ", _TIME.sub(" ", plain))):
        month = int(match["month"])
        begin = _near(month, int(match["day"]), as_of)
        if begin is None:
            continue
        if match["end_day"]:
            end = _near(int(match["end_month"] or month), int(match["end_day"]), begin)
            while end is not None and end < begin:
                end = _near(end.month, end.day, date(end.year + 1, end.month, 15))
            if end is not None:
                spans.add((begin, end))
            continue
        spans.add((begin, begin))
        for extra in re.findall(r"\d{1,2}", match["more"]):
            other = _near(month, int(extra), begin)
            if other is not None:
                spans.add((other, other))
    return sorted(spans), start_time, end_time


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


def parse_tsukuba_monthly(body: bytes, today: date) -> list[EventRecord]:
    sheet = openpyxl.load_workbook(io.BytesIO(body), read_only=True, data_only=True).worksheets[0]
    rows = list(sheet.iter_rows(values_only=True))
    header = next((i for i, row in enumerate(rows) if row and _one_line(row[0]) == "イベント等の名称"), None)
    if header is None:
        return []
    as_of = _as_of(rows, today)
    records: list[EventRecord] = []
    for row in rows[header + 1 :]:
        cells = [*row, None, None, None, None, None, None, None][:7]
        name = _one_line(cells[0])
        if not name:
            continue
        spans, start_time, end_time = event_days(_plain(cells[2]), as_of)
        if not spans:
            first = _first_day(cells[1], as_of)
            spans, start_time, end_time = ([(first, first)] if first else []), None, None
        if not spans:
            continue
        days = [Occurrence(starts_on=a, ends_on=b, start_time=start_time, end_time=end_time) for a, b in spans]
        future = upcoming(days, today)
        if not future:
            continue
        page = _one_line(cells[6])
        page = page if page and page.startswith("http") else None
        key = hashlib.sha1(f"{name}|{spans[0][0].isoformat()}".encode()).hexdigest()[:16]
        records.append(
            EventRecord(
                external_key=key,
                source_url=page or INDEX_URL,
                name=name,
                city_slug="tsukuba",
                occurrences=future,
                venue_name=_one_line(cells[3]),
                organizer_name=_one_line(cells[4]),
                official_url=page,
            )
        )
    return records


def _links(html: str) -> list[tuple[str, str]]:
    return [
        (urljoin(INDEX_URL, href), re.sub(r"<[^>]+>", "", text))
        for href, text in re.findall(r'<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>', html, flags=re.S)
    ]


def year_index_url(html: str) -> str | None:
    years = {int(n) for n in re.findall(r"/mayor/kishakaiken/R(\d+)/index\.html", html)}
    return f"{SITE}/mayor/kishakaiken/R{max(years)}/index.html" if years else None


def latest_pages(html: str) -> list[str]:
    pages = {int(page): year for year, page in re.findall(r"/mayor/kishakaiken/(R\d+)/(\d+)\.html", html)}
    return [f"{SITE}/mayor/kishakaiken/{pages[page]}/{page}.html" for page in sorted(pages, reverse=True)]


def spreadsheet_url(html: str) -> str | None:
    for url, text in _links(html):
        if url.lower().endswith(".xlsx") and "イベント情報" in text:
            return url
    return None


@dataclass(frozen=True)
class TsukubaMonthlyAdapter:
    spec: SourceSpec

    def fetch(self, fetcher: PoliteFetcher) -> Sequence[FetchResult]:
        year_index = year_index_url(fetcher.get(INDEX_URL).body.decode("utf-8", "replace"))
        if year_index is None:
            return []
        pages = latest_pages(fetcher.get(year_index).body.decode("utf-8", "replace"))
        for page in pages[:PAGES_TO_TRY]:
            url = spreadsheet_url(fetcher.get(page).body.decode("utf-8", "replace"))
            if url:
                return [fetcher.get(url)]
        return []

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        return parse_tsukuba_monthly(document.body, context.today)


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
        notes="定例記者会見のページに毎月載るExcelの、名称、実施日、場所、問い合わせ先、ページのURLを使う。電話番号は使わない",
    )
)
