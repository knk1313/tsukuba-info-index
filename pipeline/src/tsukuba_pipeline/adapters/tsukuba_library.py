import re
import unicodedata
from collections.abc import Sequence
from datetime import date
from typing import TypedDict

from bs4 import Tag

from tsukuba_pipeline.adapters.event_pages import (
    AUDIENCE_LABEL,
    FEE_LABEL,
    PageFacts,
    audience_text,
    name_key,
    readable,
    text_lines,
)
from tsukuba_pipeline.records import EventRecord

LIBRARY_EVENTS_URL = "https://www.city.tsukuba.lg.jp/library/information/event/index.html"
LIBRARY = "中央図書館"
SAME_KIND_CHARS = 3

_DAY = re.compile(r"令和(\d+)年(\d+)月(\d+)日")
_FREE_NOTE = re.compile("(参加|入場|観覧)[費料]?は?無料")
_REGULAR_ARE_FREE = re.compile("定期イベントは[^。\n]{0,12}無料")


class Program(TypedDict):
    title: str
    anchor: str
    days: list[str]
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
    text = unicodedata.normalize("NFKC", " ".join(lines))
    return [date(2018 + int(year), int(month), int(day)).isoformat() for year, month, day in _DAY.findall(text)]


def _fee(rows: dict[str, tuple[str, ...]]) -> str | None:
    for label, lines in rows.items():
        if FEE_LABEL.fullmatch(label):
            return " ".join(lines) or None
    note = _FREE_NOTE.search(" ".join(" ".join(lines) for lines in rows.values()))
    return note.group() if note else None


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
        days = _days(rows.get("開催日", ()))
        audience = next((lines for label, lines in rows.items() if AUDIENCE_LABEL.fullmatch(label) and lines), ())
        programs.append(
            Program(
                title=title,
                anchor=str(anchor["name"]),
                days=days,
                place=" ".join(rows.get("場所", ())),
                audience=audience_text(audience) if audience else None,
                fee=_fee(rows) or (None if days else regular_fee),
            )
        )
    return programs


def at_library(record: EventRecord) -> bool:
    return LIBRARY in f"{record.venue_name or ''} {record.organizer_name or ''}"


def _names_same_event(record: EventRecord, program: Program) -> bool:
    name = name_key(record.name)
    title = name_key(re.sub(r"[（(].*?[）)]", "", program["title"]))
    if not program["days"]:
        return name == title
    if not {o.starts_on.isoformat() for o in record.occurrences} <= set(program["days"]):
        return False
    if title and title in name:
        return True
    return name_key(record.venue_name or "") in name_key(program["place"]) and name[-SAME_KIND_CHARS:] in title


def with_library_program(record: EventRecord, programs: Sequence[Program]) -> tuple[EventRecord, PageFacts | None]:
    found = [program for program in programs if at_library(record) and _names_same_event(record, program)]
    if len(found) != 1:
        return record, None
    [program] = found
    link = f"{LIBRARY_EVENTS_URL}#{program['anchor']}"
    facts = PageFacts(audience=program["audience"], fee=program["fee"], categories=[])
    return record.model_copy(update={"official_url": link}), facts
