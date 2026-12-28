import json
import logging
import re
import unicodedata
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, time, timedelta
from itertools import pairwise
from typing import Any
from urllib.parse import urljoin, urlsplit

from bs4 import Tag

from tsukuba_pipeline.adapters.ai_events import led_elsewhere
from tsukuba_pipeline.adapters.base import (
    HALL_SCHEDULE_SLUG,
    ExtractContext,
    FetchedDocuments,
    FetchFailure,
    SourceSpec,
)
from tsukuba_pipeline.adapters.event_pages import (
    FAILURES_BEFORE_STOPPING,
    fee_is_free,
    fee_with_charges,
    readable,
    text_lines,
)
from tsukuba_pipeline.adapters.events import SITE_FACTS_LICENSE, Slot, japan_today, separate_slots, sessions, upcoming
from tsukuba_pipeline.event_categories import classify_event
from tsukuba_pipeline.event_status import status_in_title
from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.records import EventRecord, Record

log = logging.getLogger(__name__)

SITE = "https://www.tcf.or.jp"
LIST_URL = f"{SITE}/exhibition/"
COLUMNS = ("公演名", "日程", "場所", "備考")

_PAGE = re.compile(r"/exhibition/(\d+)/?")
_DATE = re.compile(r"(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日(?:\s*\([^)]*\))?")
_DASH = "[~〜-]"
_TIME = r"(?:[01]?\d|2[0-3]):[0-5]\d"
_ARRIVAL = "(?:開場|受付)"
_ARRIVAL_IN_BRACKETS = re.compile(rf"\([^()]*{_ARRIVAL}[^()]*\)")
_ARRIVAL_TIME = re.compile(rf"{_ARRIVAL}\s*:?\s*{_TIME}(?:\s*{_DASH}(?:\s*{_TIME})?)?|{_TIME}\s*{_ARRIVAL}")
_END_TIME = re.compile(rf"(?:終了|終演)(?:予定)?\s*:?\s*{_TIME}|{_TIME}\s*(?:頃)?\s*(?:終了|終演)")
_RANGE = re.compile(rf"({_TIME})\s*{_DASH}\s*({_TIME})")
_START = re.compile(rf"(?:開演|開始)\s*:?\s*({_TIME})(?!\s*{_DASH})|({_TIME})\s*(?:開演|(?:試合|競技)?開始)")
_NOT_OPEN = re.compile("関係者のみ")
_OF_A_CLASS_OR_CLUB = re.compile("(?<!研究)(?<!成果)(?<!活動)発表会|団体戦|対抗戦")
_SOLD_OUT = re.compile(r"\s*[(（](?:予定枚数終了|完売|受付終了)[)）]\s*$")
_SEATS = re.compile(r"<?(?:全席)?(?:自由席?|指定席?)>?(?:\(税込\))?")
_PHONE = re.compile(r"\d{2,4}-\d{2,4}-\d{3,4}|@")
_CONTACT = re.compile(r"\s*(?:TEL|℡|☎|✉|電話|メール|mail|https?:|\().*$", re.IGNORECASE)


def _plain(text: str) -> str:
    return re.sub(r"[ \t]+", " ", unicodedata.normalize("NFKC", text)).strip()


def _day(match: re.Match[str]) -> date | None:
    try:
        return date(*(int(part) for part in match.groups()))
    except ValueError:
        return None


def listed_days(text: str) -> list[tuple[date, date]]:
    plain = _plain(text)
    found = [(match, day) for match in _DATE.finditer(plain) if (day := _day(match))]
    spans: list[tuple[date, date]] = [(day, day) for _, day in found]
    for (before, first), (after, last) in pairwise(found):
        if re.fullmatch(rf"\s*{_DASH}\s*", plain[before.end() : after.start()]) and first < last:
            spans = [span for span in spans if span not in ((first, first), (last, last))]
            spans.append((first, last))
    return sorted(set(spans))


def _clock(text: str) -> time:
    hour, minute = text.split(":")
    return time(int(hour), int(minute))


def _slots(text: str) -> list[Slot]:
    rest = _ARRIVAL_TIME.sub(" ", _ARRIVAL_IN_BRACKETS.sub(" ", text))
    rest = _END_TIME.sub(" ", rest)
    slots: list[Slot] = [(_clock(start), _clock(end)) for start, end in _RANGE.findall(rest)]
    rest = _RANGE.sub(" ", rest)
    slots += [(_clock(before or after), None) for before, after in _START.findall(rest)]
    return [] if re.search(_TIME, _START.sub(" ", rest)) else separate_slots(slots)


def stated_times(lines: Sequence[str]) -> dict[date, list[Slot]]:
    plain = "\n".join(_plain(line) for line in lines)
    dates = list(_DATE.finditer(plain))
    ends = [*(match.start() for match in dates), len(plain)][1:]
    times: dict[date, list[Slot]] = {}
    for match, end in zip(dates, ends, strict=True):
        day = _day(match)
        if day:
            times[day] = [] if day in times else _slots(plain[match.end() : end])
    return times


def _fee_lines(lines: Sequence[str]) -> list[str]:
    plain = (re.sub(r"※.*|\(\s*\)", "", _plain(line)).strip() for line in lines)
    return [line for line in plain if line and not _PHONE.search(line)]


def _fee(lines: Sequence[str]) -> tuple[str | None, bool | None]:
    text = " ".join(lines)
    if not re.search("円|無料|有料", text):
        return None, None
    return fee_with_charges(text, {}), fee_is_free(_SEATS.sub("", text))


def _organizer(lines: Sequence[str]) -> str | None:
    return (_CONTACT.sub("", _plain(lines[0])).strip() or None) if lines else None


def _category(name: str, venue: str) -> str:
    return classify_event(name) or ("sports" if venue.endswith("アリーナ") else "music-culture")


def _cells(row: Tag) -> list[Tag]:
    return row.find_all(["th", "td"], recursive=False)


def parse_list(html: bytes, today: date) -> list[dict[str, Any]]:
    tables = [
        table
        for table in readable(html).find_all("table")
        if (first := table.find("tr")) and tuple(_plain(cell.get_text()) for cell in _cells(first)) == COLUMNS
    ]
    if not tables:
        raise LookupError("つくば文化振興財団のイベント情報に、公演名・日程・場所・備考の表が見つからない")
    rows = []
    for row in tables[0].find_all("tr")[1:]:
        cells = _cells(row)
        link = cells[0].find("a", href=True) if len(cells) == len(COLUMNS) else None
        url = urljoin(LIST_URL, link["href"]) if link else ""
        name, days, venue, note = (" ".join(text_lines([cell])) for cell in cells) if link else ("",) * 4
        spans = listed_days(days)
        if (
            urlsplit(url).netloc != urlsplit(SITE).netloc
            or not _PAGE.fullmatch(urlsplit(url).path)
            or not any(end >= today for _, end in spans)
            or _NOT_OPEN.search(note)
            or _OF_A_CLASS_OR_CLUB.search(name)
        ):
            continue
        rows.append({"url": url, "name": name, "days": days, "venue": venue})
    return rows


def parse_page(html: bytes) -> dict[str, list[str]] | None:
    soup = readable(html)
    for withdrawn in soup.find_all(["del", "s", "strike"]):
        withdrawn.decompose()
    for table in soup.find_all("table"):
        found: dict[str, list[str]] = {}
        for row in table.find_all("tr"):
            cells = _cells(row)
            if len(cells) == 2:
                found.setdefault(re.sub(r"\s", "", _plain(cells[0].get_text())), list(text_lines([cells[1]])))
        when = found.get("開催日時") or found.get("日時")
        if when:
            organizer = next((lines for label, lines in found.items() if label.startswith("主催")), [])
            return {
                "when": when,
                "fee": _fee_lines(found.get("料金") or found.get("入場方法") or []),
                "organizer": [name] if (name := _organizer(organizer)) else [],
            }
    return None


@dataclass(frozen=True)
class TsukubaHallsAdapter:
    spec: SourceSpec

    def fetch(self, fetcher: PoliteFetcher) -> Sequence[FetchResult]:
        documents: list[FetchResult] = []
        failures: list[FetchFailure] = []
        in_a_row = 0
        for row in parse_list(fetcher.get(LIST_URL).body, japan_today()):
            try:
                page = fetcher.get(row["url"])
                facts = None if led_elsewhere(page) else parse_page(page.body)
                in_a_row = 0
            except Exception as error:
                log.warning("skip %s: %r", row["url"], error)
                failures.append(FetchFailure(row["url"], repr(error)))
                in_a_row += 1
                if in_a_row == FAILURES_BEFORE_STOPPING:
                    break
                continue
            body = json.dumps(row | {"page": facts}, ensure_ascii=False, sort_keys=True).encode()
            documents.append(FetchResult(row["url"], page.status, "application/json", body))
        return FetchedDocuments(documents, failures)

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        row = json.loads(document.body)
        page = row["page"] or {"when": [], "fee": [], "organizer": []}
        times = stated_times(page["when"])
        spans = listed_days(row["days"])
        if any(_NOT_OPEN.search(line) for line in page["fee"]):
            return []
        occurrences = [
            occurrence
            for begin, end in spans
            for occurrence in sessions([(begin, end)], times.get(begin, []) if begin == end else [])
        ]
        future = upcoming(occurrences, context.today)
        if not future:
            return []
        path = _PAGE.fullmatch(urlsplit(row["url"]).path)
        assert path is not None
        fee, is_free = _fee(page["fee"])
        name = _SOLD_OUT.sub("", row["name"])
        return [
            EventRecord(
                external_key=path[1],
                source_url=row["url"],
                name=name,
                event_status=status_in_title(name) or "unknown",
                city_slug="tsukuba",
                category_slug=_category(name, row["venue"]),
                occurrences=future,
                venue_name=row["venue"] or None,
                fee_text=fee,
                is_free=is_free,
                organizer_name=next(iter(page["organizer"]), None),
                official_url=row["url"],
            )
        ]


TSUKUBA_HALLS = TsukubaHallsAdapter(
    spec=SourceSpec(
        slug=HALL_SCHEDULE_SLUG,
        name="つくば文化振興財団のイベント情報",
        url=LIST_URL,
        fetch_method="html",
        license=SITE_FACTS_LICENSE,
        attribution="公益財団法人つくば文化振興財団「イベント情報」",
        commercial_use="allowed",
        permission_required=False,
        fetch_interval=timedelta(days=1),
        open_data=False,
        notes="ノバホール、つくばカピオなどの催しの、名称、日時、会場、料金、主催者だけを使う。"
        "紹介文、写真、電話番号、メールアドレスは使わない。利用規約のページはなく、著作権の表示だけがある（2026-12-28に確認）",
    )
)
