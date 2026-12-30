import re
import unicodedata
from collections.abc import Sequence
from datetime import date
from typing import TypedDict

from bs4 import Tag

from tsukuba_pipeline.adapters.event_pages import (
    AUDIENCE_LABEL,
    EXTRA_CHARGE_LABEL,
    FEE_LABEL,
    PageFacts,
    audience_text,
    fee_with_charges,
    name_key,
    readable,
    text_lines,
    with_facts,
)
from tsukuba_pipeline.adapters.events import Slot, numbered_slots, sessions
from tsukuba_pipeline.event_status import without_status
from tsukuba_pipeline.reconcile import HOURS_UNREAD
from tsukuba_pipeline.records import EventRecord

LIBRARY_EVENTS_URL = "https://www.city.tsukuba.lg.jp/library/information/event/index.html"
LIBRARY = "中央図書館"
MIN_NAME_CHARS = 6

_DAY = re.compile(r"(?:令和(\d+)年)?(?:(\d+)月)?(\d+)日")
_REGULAR = re.compile("毎週|毎月|隔週")
_FREE_NOTE = re.compile("(参加|入場|観覧)[費料]?は?無料")
_OTHER_CHARGE = re.compile("円|有料|実費|別途|自己負担|各自負担")
_REGULAR_ARE_FREE = re.compile("定期イベントは[^。\n]{0,12}無料")


class Program(TypedDict):
    title: str
    anchor: str
    regular: bool
    days: list[str]
    hours: str
    place: str
    audience: str | None
    fee: str | None


def _rows(table: Tag) -> dict[str, tuple[str, ...]]:
    rows: dict[str, tuple[str, ...]] = {}
    for row in table.find_all("tr"):
        label, value = row.find("th"), row.find("td")
        if label is not None and value is not None:
            rows["".join(label.get_text().split())] = text_lines([value])
    return rows


def _days(lines: Sequence[str]) -> list[str]:
    days: list[str] = []
    year = month = None
    for new_year, new_month, day in _DAY.findall(unicodedata.normalize("NFKC", " ".join(lines))):
        year = 2018 + int(new_year) if new_year else year
        month = int(new_month) if new_month else month
        if year is None or month is None:
            return []
        try:
            days.append(date(year, month, int(day)).isoformat())
        except ValueError:
            return []
    return days


def _fee(rows: dict[str, tuple[str, ...]], otherwise: str | None) -> str | None:
    fee = next((" ".join(lines) for label, lines in rows.items() if FEE_LABEL.fullmatch(label)), "")
    charges = {label: " ".join(lines) for label, lines in rows.items() if EXTRA_CHARGE_LABEL.fullmatch(label)}
    if fee or charges:
        return fee_with_charges(fee, charges)
    text = "\n".join(line for lines in rows.values() for line in lines)
    if _OTHER_CHARGE.search(text):
        return None
    return next((clause for clause in re.split(r"[、。\s]", text) if _FREE_NOTE.fullmatch(clause)), otherwise)


def library_programs(html: bytes) -> list[Program]:
    soup = readable(html)
    regular_fee = "無料" if _REGULAR_ARE_FREE.search(soup.get_text()) else None
    programs: list[Program] = []
    for anchor in soup.select("a[name]"):
        table = anchor.find_next(lambda tag: tag.name == "table" or (tag.name == "a" and tag.has_attr("name")))
        title = " ".join(anchor.get_text().split())
        if table is None or table.name != "table" or not title:
            continue
        rows = _rows(table)
        when = rows.get("開催日", ())
        regular = bool(_REGULAR.search(" ".join(when)))
        days = [] if regular else _days(when)
        if not regular and not days:
            continue
        audience = next((lines for label, lines in rows.items() if AUDIENCE_LABEL.fullmatch(label) and lines), ())
        programs.append(
            Program(
                title=title,
                anchor=str(anchor["name"]),
                regular=regular,
                days=days,
                hours=" ".join(rows.get("時間", ())),
                place=" ".join(rows.get("場所", ())),
                audience=audience_text(audience) if audience else None,
                fee=_fee(rows, regular_fee if regular else None),
            )
        )
    return programs


def at_library(record: EventRecord) -> bool:
    return LIBRARY in f"{record.venue_name or ''} {record.organizer_name or ''}"


def _without(brackets: str, text: str) -> str:
    return name_key(re.sub(brackets, "", unicodedata.normalize("NFKC", text)))


def _shortened(name: str, title: str) -> bool:
    letters = iter(title)
    return len(name) >= MIN_NAME_CHARS and all(letter in letters for letter in name)


def _same_event(record: EventRecord, program: Program) -> bool:
    listed = without_status(record.name)
    round_brackets = r"\(.*?\)"
    if program["regular"]:
        same = name_key(listed) == name_key(program["title"])
        same = same or _without(round_brackets, listed) == _without(round_brackets, program["title"])
        return same and LIBRARY in (record.venue_name or "")
    if not {o.starts_on.isoformat() for o in record.occurrences} <= set(program["days"]):
        return False
    name, title = name_key(listed), _without(r"\(.*?\)|~.*?~", program["title"])
    if len(title) >= MIN_NAME_CHARS and title in name or name == title:
        return True
    venue = name_key(record.venue_name or "")
    return bool(venue) and venue in name_key(program["place"]) and _shortened(name, title)


def with_library_sessions(
    record: EventRecord, listed: Sequence[Slot], programs: Sequence[Program] | None
) -> EventRecord:
    days = [(o.starts_on, o.ends_on) for o in record.occurrences]
    if len(listed) < 2 or not at_library(record) or any(first != last for first, last in days):
        return record
    if not programs:
        return record.model_copy(update={"flags": [*record.flags, HOURS_UNREAD]})
    found = [program for program in programs if _same_event(record, program)]
    if len(found) != 1 or not found[0]["regular"]:
        return record
    if list(listed) not in (numbered_slots(found[0]["hours"], "回"), numbered_slots(found[0]["hours"], "部")):
        return record
    return record.model_copy(update={"occurrences": sessions(days, listed)})


def with_library_program(record: EventRecord, programs: Sequence[Program] | None) -> EventRecord:
    if not at_library(record):
        return record
    if not programs:
        return with_facts(record, None)
    found = [program for program in programs if _same_event(record, program)]
    if len(found) != 1:
        return with_facts(record, PageFacts(audience=None, fee=None, categories=[]))
    [program] = found
    linked = record.model_copy(update={"official_url": f"{LIBRARY_EVENTS_URL}#{program['anchor']}"})
    return with_facts(linked, PageFacts(audience=program["audience"], fee=program["fee"], categories=[]))
