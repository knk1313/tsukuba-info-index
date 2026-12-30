import json
import re
import unicodedata
from collections.abc import Callable, Iterable, Sequence, Set
from dataclasses import dataclass, replace
from datetime import date, datetime, time, timedelta, timezone
from itertools import pairwise
from typing import Literal
from urllib.parse import urljoin

from tsukuba_pipeline.adapters.base import ExtractContext, SourceSpec
from tsukuba_pipeline.adapters.event_pages import (
    PageFacts,
    name_key,
    on_the_same_site,
    page_facts,
    page_hours,
    page_venue,
    read_pages,
    with_facts,
)
from tsukuba_pipeline.event_status import status_in_title
from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.municipalities import NOT_THE_VENUE, held_in
from tsukuba_pipeline.reconcile import HOURS_UNREAD
from tsukuba_pipeline.records import EventRecord, Occurrence, Record

SITE_FACTS_LICENSE = "公式サイト（事実とリンクだけを使う）"

_TIME_PART = r"(午前|午後)?(\d{1,2})時(?:(\d{1,2})分|半)?|正午"
_TIME_RANGE = re.compile(rf"(?P<start>{_TIME_PART})から(?P<end>{_TIME_PART})まで")
_STATED = r"(?:(?:午前|午後)\d{1,2}時(?:\d{1,2}分|半)?|正午)"
_STATED_END = r"(?:(?:午前|午後)?\d{1,2}時(?:\d{1,2}分|半)?|正午)"
_STATED_RANGE = rf"(?P<start>{_STATED})(?:から|[~〜])(?P<end>{_STATED_END})(?:まで)?"
_CLOCK_TIME = _STATED_END
_CLOCK_RANGE = rf"(?P<start>{_CLOCK_TIME})(?:から|[~〜])(?P<end>{_CLOCK_TIME})(?:まで)?"
_SURE_WITHOUT_MERIDIEM = range(9, 24)
_EACH = "(?:各[回日]:?)?"
_ONE_RANGE = re.compile(_EACH + _CLOCK_RANGE)
_RECEPTION_THEN_START = re.compile(
    rf"\(受付時間\)(?P<reception>{_CLOCK_TIME})(?:から|[~〜])\(開始時間\)(?P<start>{_CLOCK_TIME})(?:から|[~〜])"
)
_ONE_START = re.compile(
    rf"{_EACH}(?:開場:?{_STATED})?(?:(?:開演|開始):?(?P<after>{_STATED})|(?P<before>{_STATED})(?:開演|(?:試合)?開始))"
    r"(?:(?:\(注記\))?開場は\d+分前)?"
)
_NUMBERED_RANGES = {unit: re.compile(rf"第\d+{unit}:?{_CLOCK_RANGE}") for unit in ("回", "部")}
_NAMED_RANGE = re.compile(rf"(?P<name>[^\d:()]+):{_CLOCK_RANGE}")
_NOT_A_PART = re.compile("受付|受け付け|開場|集合|締切|締め切り|申込")
_BOTH_CAN_BE_JOINED = "(注記)両方の体験も可"
_CEREMONY = "式典"
_PROGRAM_LABEL = re.compile(rf"({_CEREMONY}|オープニング|受付|開場):")
_PROGRAM_TIME = re.compile(rf"{_STATED_RANGE}|(?P<only>{_STATED})(?:から)?")
_NOTE = "(注記)"
_CLOCK = re.compile(r"\d時|\d:\d|正午")
_CEREMONY_MOVED = re.compile(rf"{_CEREMONY}[^。]*(?:{_CLOCK.pattern})")
_PROVISIONAL_END = re.compile("終了[^。]*予定")
_ONE_ADDRESS = (
    r"(?:茨城県)?[^\s\d（）()【】：:、，]{1,6}?[市町村][^\s\d（）()【】：:、，]*\d[\d\-‐－–ー番地の号]*"
)
_VENUE_END = r"[^\s（(【［\[「、，,／/・：:のがは先者]"
_VENUE_THEN_ADDRESS = re.compile(
    rf"(?P<venue>(?:(?!住所[：:]).)*{_VENUE_END})\s*住所[：:]\s*(?P<address>{_ONE_ADDRESS})",
    re.DOTALL,
)
_VENUE_THEN_BRACKETED_ADDRESS = re.compile(
    rf"(?P<venue>.*{_VENUE_END})\s*[（(](?!\w{{1,6}}?市(?:民|在|役所))(?P<address>{_ONE_ADDRESS})[）)]\s*(?P<room>\d+階.*)?"
)
_MORE_THAN_ONE_VENUE = re.compile(
    rf"{NOT_THE_VENUE}|集合|駐車場|または|又は|もしくは|および|及び|ほか|と|[、，,／/：:→①-⑳]|[（(][^（）()]*\d"
)

Slot = tuple[time | None, time | None]


def parse_japanese_time(text: str) -> time | None:
    if text == "正午":
        return time(12, 0)
    match = re.fullmatch(_TIME_PART, text)
    if not match:
        return None
    meridiem, hour_text, minute_text = match.groups()
    hour = int(hour_text)
    minute = 30 if text.endswith("半") else int(minute_text or 0)
    if meridiem == "午後" and hour < 12:
        hour += 12
    if hour > 23 or minute > 59:
        return None
    return time(hour, minute)


def parse_time_range(text: str) -> tuple[time | None, time | None]:
    match = _TIME_RANGE.search(text)
    if not match:
        return None, None
    return parse_japanese_time(match.group("start")), parse_japanese_time(match.group("end"))


def separate_slots(slots: Sequence[Slot]) -> list[Slot]:
    timed = [(start, end) for start, end in slots if start is not None]
    ordered = sorted(timed, key=lambda slot: slot[0])
    forward = all(end is None or start < end for start, end in ordered)
    apart = all((end or start) <= later and start != later for (start, end), (later, _) in pairwise(ordered))
    return [*ordered] if len(ordered) == len(slots) and forward and apart else []


def _clock_time(text: str) -> time | None:
    clock = parse_japanese_time(text)
    sure = text.startswith(("午前", "午後", "正午")) or (clock and clock.hour in _SURE_WITHOUT_MERIDIEM)
    return clock if sure else None


def _clock_range(match: re.Match[str]) -> Slot:
    if match["start"].startswith(("午前", "午後", "正午")):
        return _stated_range(match)
    start, end = _clock_time(match["start"]), _clock_time(match["end"])
    return (start, end) if start and end else (None, None)


def _stated_range(match: re.Match[str]) -> Slot:
    start, end = match["start"], match["end"]
    if not end.startswith(("午前", "午後", "正午")):
        end = ("午前" if start == "正午" else start[:2]) + end
    return parse_japanese_time(start), parse_japanese_time(end)


def _ceremony_slot(plain: str) -> Slot | None:
    before, *parts = _PROGRAM_LABEL.split(plain)
    labels, values = parts[::2], [value.partition(_NOTE) for value in parts[1::2]]
    times = [_PROGRAM_TIME.fullmatch(value) for value, _, _ in values]
    if before or labels.count(_CEREMONY) != 1 or not all(times):
        return None
    index = labels.index(_CEREMONY)
    ceremony, own_note = times[index], values[index][2]
    notes = [note for _, _, note in values]
    if _CLOCK.search(own_note) or any(_CEREMONY_MOVED.search(note) for note in notes):
        return None
    if ceremony["only"]:
        return parse_japanese_time(ceremony["only"]), None
    start, end = _stated_range(ceremony)
    return start, None if any(_PROVISIONAL_END.search(note) for note in notes) else end


def _unspaced(text: str) -> str:
    return re.sub(r"\s", "", unicodedata.normalize("NFKC", text))


def stated_slots(text: str, one_day: bool) -> list[Slot]:
    plain = _unspaced(text)
    if match := _ONE_RANGE.fullmatch(plain):
        return separate_slots([_clock_range(match)])
    if match := _RECEPTION_THEN_START.fullmatch(plain):
        reception, start = _clock_time(match["reception"]), _clock_time(match["start"])
        return [(start, None)] if reception and start and reception <= start else []
    if match := _ONE_START.fullmatch(plain):
        return separate_slots([(parse_japanese_time(match["after"] or match["before"]), None)])
    if one_day and (slot := _ceremony_slot(plain)):
        return separate_slots([slot])
    return numbered_slots(text, "回") if one_day else []


def numbered_slots(text: str, unit: Literal["回", "部"]) -> list[Slot]:
    plain, numbered = _unspaced(text), _NUMBERED_RANGES[unit]
    if numbered.sub("", plain):
        return []
    return separate_slots([_clock_range(match) for match in numbered.finditer(plain)])


def _slots_of_parts_in_the_title(text: str, title: str, one_day: bool) -> list[Slot]:
    plain = _unspaced(text)
    listed = plain.removesuffix(_BOTH_CAN_BE_JOINED)
    parts = list(_NAMED_RANGE.finditer(listed))
    names = [part["name"] for part in parts]
    if len(parts) < 2 or _NAMED_RANGE.sub("", listed) or any(_NOT_A_PART.search(name) for name in names):
        return []
    if name_key("".join(names)) != name_key(title) or (listed == plain and not one_day):
        return []
    return separate_slots([_clock_range(part) for part in parts])


def _moriya_slots(item: dict, one_day: bool) -> list[Slot]:
    times = item.get("times") or []
    if not times:
        text = item.get("time_texts") or ""
        return stated_slots(text, one_day) or _slots_of_parts_in_the_title(text, item["eventtitle"], one_day)
    if len(times) == 1:
        return [parse_time_range(times[0])]
    return separate_slots([parse_time_range(text) for text in times]) if one_day else []


def sessions(spans: Iterable[tuple[date, date]], slots: Sequence[Slot]) -> list[Occurrence]:
    return [
        Occurrence(starts_on=begin, ends_on=end, start_time=start_time, end_time=end_time)
        for begin, end in spans
        for start_time, end_time in slots or [(None, None)]
    ]


def _slash_date(text: str) -> date | None:
    try:
        year, month, day = (int(part) for part in text.split("/"))
        return date(year, month, day)
    except ValueError:
        return None


def upcoming(occurrences: Iterable[Occurrence], today: date) -> list[Occurrence]:
    return sorted((o for o in occurrences if o.ends_on >= today), key=lambda o: (o.starts_on, o.ends_on))


def _moriya_spans(periods: list) -> list[tuple[date, date]]:
    spans: list[tuple[date, date]] = []
    for period in periods:
        for span in period if isinstance(period, list) else [period]:
            begin, end = _slash_date(span.get("from", "")), _slash_date(span.get("to", ""))
            if begin and end and end >= begin:
                spans.append((begin, end))
    return sorted(spans)


def _days_in(spans: list[tuple[date, date]]) -> set[date]:
    return {begin + timedelta(days=i) for begin, end in spans for i in range((end - begin).days + 1)}


def _venue_and_address(text: str) -> tuple[str | None, str | None]:
    if match := _VENUE_THEN_ADDRESS.fullmatch(text):
        return match["venue"], match["address"]
    if match := _VENUE_THEN_BRACKETED_ADDRESS.fullmatch(text):
        venue = " ".join(filter(None, (match["venue"], match["room"])))
        if not _MORE_THAN_ONE_VENUE.search(venue):
            return venue, match["address"]
    return text or None, None


def _moriya_items(body: bytes) -> list[dict]:
    text = body.decode("utf-8")
    start = text.index("events:") + len("events:")
    items, _ = json.JSONDecoder().raw_decode(text[start:].lstrip())
    return items


def parse_moriya_events(body: bytes, base_url: str, today: date) -> list[EventRecord]:
    records: list[EventRecord] = []
    for item in _moriya_items(body):
        title = (item.get("eventtitle") or "").strip()
        path = item.get("url")
        if not title or not path:
            continue
        days = sorted({day for day in (_slash_date(t) for t in item.get("opendays") or []) if day})
        spans = _moriya_spans(item.get("kikandays") or [])
        if spans and (not days or set(days) == _days_in(spans)):
            occurrences = sessions(spans, [])
        else:
            occurrences = sessions([(day, day) for day in days], _moriya_slots(item, one_day=len(days) == 1))
        future = upcoming(occurrences, today)
        if not future:
            continue
        url = urljoin(base_url, path)
        venue, address = _venue_and_address((item.get("place2") or "").strip())
        city, outside = held_in("moriya", address, venue)
        records.append(
            EventRecord(
                external_key=path,
                source_url=url,
                name=title,
                city_slug=city,
                source_city_slug="moriya",
                occurrences=future,
                event_status=status_in_title(title) or "unknown",
                venue_name=venue,
                address=address,
                official_url=url,
                flags=outside,
            )
        )
    return records


def parse_tsukuba_calendar(body: bytes, today: date) -> list[EventRecord]:
    items = json.loads(body.decode("utf-8"))
    records: list[EventRecord] = []
    for item in items:
        name = (item.get("page_name") or "").strip()
        url = item.get("url")
        if not name or not url:
            continue
        occurrences: list[Occurrence] = []
        for pair in item.get("date_list") or []:
            if not isinstance(pair, list) or len(pair) != 2:
                continue
            try:
                begin, end = date.fromisoformat(pair[0]), date.fromisoformat(pair[1])
            except (TypeError, ValueError):
                continue
            if end >= begin:
                occurrences.append(Occurrence(starts_on=begin, ends_on=end))
        future = upcoming(occurrences, today)
        if not future:
            continue
        records.append(
            EventRecord(
                external_key=str(item.get("page_no") or url),
                source_url=url,
                name=name,
                event_status=status_in_title(name) or "unknown",
                city_slug="tsukuba",
                source_city_slug="tsukuba",
                occurrences=future,
                official_url=url,
            )
        )
    return records


def japan_today() -> date:
    return datetime.now(timezone(timedelta(hours=9))).date()


class CalendarPageFacts(PageFacts):
    venue: str | None
    held_on: str | None
    hours: str | None


def _calendar_page_facts(_url: str, html: bytes) -> CalendarPageFacts:
    held_on, hours = page_hours(html) or (None, None)
    return CalendarPageFacts(
        **page_facts(html),
        venue=page_venue(html),
        held_on=held_on.isoformat() if held_on else None,
        hours=hours,
    )


def _only_day_without_hours(record: EventRecord) -> date | None:
    days = {day for o in record.occurrences for day in (o.starts_on, o.ends_on)}
    return days.pop() if len(days) == 1 and not any(o.start_time for o in record.occurrences) else None


def _with_page_hours(record: EventRecord, facts: CalendarPageFacts) -> EventRecord:
    day, hours = _only_day_without_hours(record), facts["hours"]
    slots = stated_slots(hours, one_day=True) if hours else []
    if day is None or facts["held_on"] != day.isoformat() or not slots:
        return record
    return record.model_copy(
        update={
            "occurrences": sessions([(day, day)], slots),
            "evidence": {**record.evidence, "occurrences": hours},
        }
    )


def _with_calendar_page(record: EventRecord, facts: CalendarPageFacts | None, hours_on_page: bool) -> EventRecord:
    read = with_facts(record, facts)
    if facts:
        return _with_page_venue(_with_page_hours(read, facts), facts["venue"])
    if hours_on_page and _only_day_without_hours(record):
        return read.model_copy(update={"flags": [*read.flags, HOURS_UNREAD]})
    return read


def _with_page_venue(record: EventRecord, venue: str | None) -> EventRecord:
    if record.venue_name or not venue:
        return record
    assert record.source_city_slug is not None
    city, outside = held_in(record.source_city_slug, None, venue)
    return record.model_copy(
        update={
            "venue_name": venue,
            "city_slug": city,
            "flags": [*outside, *record.flags],
            "evidence": {**record.evidence, "venue_name": venue},
        }
    )


def _with_pages(
    fetcher: PoliteFetcher, calendar: FetchResult, parse: Callable[[bytes, date], list[EventRecord]]
) -> FetchResult:
    urls = sorted({record.source_url for record in parse(calendar.body, japan_today())})
    pages = read_pages(fetcher, urls, calendar.url, _calendar_page_facts)
    content = {"calendar": calendar.body.decode("utf-8"), "pages": pages}
    body = json.dumps(content, ensure_ascii=False, sort_keys=True).encode()
    return replace(calendar, content_type="application/json", body=body)


def _records_with_pages(
    document: FetchResult,
    today: date,
    parse: Callable[[bytes, date], list[EventRecord]],
    keys_with_listed_hours: Callable[[bytes], Set[str]],
) -> list[EventRecord]:
    content = json.loads(document.body)
    calendar = content["calendar"].encode()
    listed = keys_with_listed_hours(calendar)
    return [
        _with_calendar_page(
            record,
            content["pages"].get(record.source_url),
            hours_on_page=record.external_key not in listed and on_the_same_site(record.source_url, document.url),
        )
        for record in parse(calendar, today)
    ]


def _moriya_keys_with_listed_hours(body: bytes) -> Set[str]:
    return {
        item["url"]
        for item in _moriya_items(body)
        if item.get("url") and "".join([*(item.get("times") or []), item.get("time_texts") or ""]).strip()
    }


@dataclass(frozen=True)
class MoriyaEventsAdapter:
    spec: SourceSpec
    data_url: str = "https://www.city.moriya.ibaraki.jp/event.js"
    base_url: str = "https://www.city.moriya.ibaraki.jp/"

    def _parse(self, body: bytes, today: date) -> list[EventRecord]:
        return parse_moriya_events(body, self.base_url, today)

    def fetch(self, fetcher: PoliteFetcher) -> Sequence[FetchResult]:
        return [_with_pages(fetcher, fetcher.get(self.data_url), self._parse)]

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        return _records_with_pages(document, context.today, self._parse, _moriya_keys_with_listed_hours)


@dataclass(frozen=True)
class TsukubaCalendarAdapter:
    spec: SourceSpec
    data_url: str = "https://www.city.tsukuba.lg.jp/calendar.json"

    def fetch(self, fetcher: PoliteFetcher) -> Sequence[FetchResult]:
        return [_with_pages(fetcher, fetcher.get(self.data_url), parse_tsukuba_calendar)]

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        return _records_with_pages(document, context.today, parse_tsukuba_calendar, lambda _: frozenset())


def _site_spec(slug: str, name: str, url: str, attribution: str, notes: str) -> SourceSpec:
    return SourceSpec(
        slug=slug,
        name=name,
        url=url,
        fetch_method="json",
        license=SITE_FACTS_LICENSE,
        attribution=attribution,
        commercial_use="allowed",
        permission_required=False,
        fetch_interval=timedelta(days=1),
        open_data=False,
        notes=notes,
    )


MORIYA_EVENTS = MoriyaEventsAdapter(
    spec=_site_spec(
        "moriya-events",
        "守谷市 イベントカレンダー",
        "https://www.city.moriya.ibaraki.jp/event_calendar.html",
        "守谷市ホームページ「イベントカレンダー」",
        "event.jsの名称、開催日、時刻、会場、URLと、各ページの対象、料金、開催場所、開催日、開催時間、イベントカテゴリだけを使う。説明文は使わない",
    )
)

TSUKUBA_CALENDAR = TsukubaCalendarAdapter(
    spec=_site_spec(
        "tsukuba-calendar",
        "つくば市 イベントカレンダー",
        "https://www.city.tsukuba.lg.jp/calendar.html",
        "つくば市ホームページ「イベントカレンダー」",
        "calendar.jsonのページ名、期間、URLと、各ページの対象、料金、開催場所、開催日、開催時間だけを使う。イベントでないお知らせも含むため、全件を確認待ちに入れる",
    )
)
