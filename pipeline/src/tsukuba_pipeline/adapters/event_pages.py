import logging
import re
import unicodedata
from collections.abc import Callable, Mapping, Sequence
from copy import copy
from datetime import date
from typing import NamedTuple, TypedDict
from urllib.parse import urlsplit

from bs4 import BeautifulSoup, NavigableString, Tag

from tsukuba_pipeline.adapters.ai_events import led_elsewhere, page_gone
from tsukuba_pipeline.event_categories import category_from_city
from tsukuba_pipeline.http import PoliteFetcher
from tsukuba_pipeline.reconcile import PAGE_READ, PAGE_UNREAD
from tsukuba_pipeline.records import EventRecord

log = logging.getLogger(__name__)

AUDIENCE_LABEL = re.compile("(主な)?対象者?|参加資格|.*参加対象者")
FEE_LABEL = re.compile("参加費|参加料|費用|料金|受講料|入場料|観覧料|鑑賞料")
EXTRA_CHARGE_LABEL = re.compile("(材料|教材|テキスト|資料|保険|入館|入園|食事|昼食|体験)(費|料|代)")
VENUE_LABEL = re.compile("開催場所")
HELD_ON_LABEL = re.compile("開催日")
HOURS_LABEL = re.compile("開催時間")
HELD_ON = re.compile(
    r"(?:(?P<year>\d{4})|令和(?P<reiwa>\d+))年(?P<month>\d+)月(?P<day>\d+)日(?:\((?P<weekday>[月火水木金土日])(?:曜日?)?\))?"
)
WEEKDAYS = "月火水木金土日"
VENUE_ELSEWHERE = re.compile("[上下]記|以下|次の|別紙|参照|こちら|ご覧|外部サイト|未定|調整中")
HEADINGS = ("h1", "h2", "h3", "h4", "h5", "h6", "dt")
BLOCKS = ("p", "li", "div", "dd", "tr")
AMOUNT = re.compile(r"[1-9]\d*[百千万]*円|[¥\\][1-9]")
FREE = re.compile(
    r"((参加|入場|観覧|受講|鑑賞)[費料]?は?)?(無料|0円)(です)?。?"
    r"(\(((事前)?(申し?込み?|予約)(・(当日)?(申し?込み?|予約)両方可能|不要|制)|要(事前)?(申し?込み?|予約)|(傷害)?保険は主催者側?[がで](加入|負担))\))?"
)
MAX_AUDIENCE_CHARS = 80
MAX_FIRST_LINE_CHARS = 60
MAX_FEE_CHARS = 120
MAX_VENUE_CHARS = 60
MIN_SESSION_NAME_CHARS = 8
SESSION_HEADINGS = ("h2", "h3", "h4", "h5")
PLAIN_AUDIENCE_LABELS = ("対象", "対象者", "参加資格")
FAILURES_BEFORE_STOPPING = 3


class Section(NamedTuple):
    lines: tuple[str, ...]
    split: bool


class PageFacts(TypedDict):
    audience: str | None
    fee: str | None
    categories: list[str]


def text_lines(parts: Sequence[Tag]) -> tuple[str, ...]:
    text = "\n".join(part.get_text("") for part in parts)
    return tuple(line for line in (" ".join(raw.split()) for raw in text.split("\n")) if line)


def _level(heading: Tag) -> int:
    return HEADINGS.index(heading.name)


def _before(heading: Tag, part: Tag) -> Tag:
    position = [id(node) for node in part.descendants].index(id(heading))
    kept = copy(part)
    for node in list(kept.descendants)[position:]:
        node.extract()
    return kept


def _section(heading: Tag) -> Section:
    parts: list[Tag] = []
    for sibling in heading.find_next_siblings():
        inner = sibling if sibling.name in HEADINGS else sibling.find(HEADINGS)
        if inner is None:
            parts.append(sibling)
            continue
        if inner is not sibling:
            parts.append(_before(inner, sibling))
        inside_definition = heading.name == "dt" and inner is not sibling
        return Section(text_lines(parts), split=inside_definition or _level(inner) > _level(heading))
    return Section(text_lines(parts), split=False)


def _sections(headings: Sequence[Tag], labels: re.Pattern[str]) -> dict[str, set[Section]]:
    found: dict[str, set[Section]] = {}
    for heading in headings:
        label = "".join(heading.get_text().split())
        if labels.fullmatch(label):
            section = _section(heading)
            if section.lines or section.split:
                found.setdefault(label, set()).add(section)
    return found


def audience_text(lines: tuple[str, ...]) -> str | None:
    whole = " ".join(lines)
    if len(whole) <= MAX_AUDIENCE_CHARS:
        return whole or None
    if len(lines[0]) > MAX_FIRST_LINE_CHARS or re.match("次の|以下の|下記", lines[0]):
        return None
    return f"{lines[0]}（ほかにも条件あり）"


def name_key(text: str) -> str:
    return re.sub(r"[\W_]", "", unicodedata.normalize("NFKC", text))


def _term(label: str) -> str:
    return name_key(re.sub(r"参加対象者$|令和\d+年度", "", unicodedata.normalize("NFKC", label)))


def _audiences(headings: Sequence[Tag], name: str) -> list[Section]:
    by_label = _sections(headings, AUDIENCE_LABEL)
    of_terms = {label: found for label, found in by_label.items() if label.endswith("参加対象者") and _term(label)}
    mine = [section for label, found in of_terms.items() if _term(label) in name_key(name) for section in found]
    plain = [section for label in PLAIN_AUDIENCE_LABELS for section in by_label.get(label, ())]
    loose = [section for label, found in by_label.items() if label not in of_terms for section in found]
    return mine or plain or loose


def _one_audience(sections: Sequence[Section]) -> str | None:
    values = {section.lines for section in sections if section.lines}
    return audience_text(values.pop()) if len(values) == 1 else None


def fee_with_charges(fee: str, charges: Mapping[str, str]) -> str | None:
    whole = " ".join([*([fee] if fee else []), *(f"{label}：{text}" for label, text in charges.items())])
    return whole if whole and len(whole) <= MAX_FEE_CHARS else None


def _charges(headings: Sequence[Tag]) -> tuple[set[Section], dict[str, set[Section]]]:
    fees = {section for found in _sections(headings, FEE_LABEL).values() for section in found}
    return fees, _sections(headings, EXTRA_CHARGE_LABEL)


def _one_fee(fees: set[Section], extras: Mapping[str, set[Section]]) -> str | None:
    every = [*fees, *(section for found in extras.values() for section in found)]
    if len(fees) > 1 or any(len(found) > 1 for found in extras.values()) or any(section.split for section in every):
        return None
    fee = " ".join(line for section in fees for line in section.lines)
    return fee_with_charges(fee, {label: " ".join(section.lines) for label, [section] in extras.items()})


def _under(headings: Sequence[Tag], start: int) -> list[Tag]:
    under = []
    for heading in headings[start + 1 :]:
        if _level(heading) <= _level(headings[start]):
            break
        under.append(heading)
    return under


def _session(headings: Sequence[Tag], name: str) -> int | None:
    wanted = name_key(name)
    named = [
        index
        for index, heading in enumerate(headings)
        if heading.name in SESSION_HEADINGS
        and len(key := name_key(heading.get_text())) >= MIN_SESSION_NAME_CHARS
        and key in wanted
    ]
    if not named:
        return None
    deepest = max(_level(headings[index]) for index in named)
    found = [index for index in named if _level(headings[index]) == deepest]
    return found[0] if len(found) == 1 else None


def _outside_sessions(headings: Sequence[Tag], session: int) -> list[Tag]:
    inside: set[int] = set()
    for index, heading in enumerate(headings):
        if _level(heading) == _level(headings[session]):
            inside.update(id(under) for under in _under(headings, index))
    return [heading for heading in headings if id(heading) not in inside]


def readable(html: bytes) -> BeautifulSoup:
    soup = BeautifulSoup(html, "lxml")
    for hidden in soup.find_all(["script", "style"]):
        hidden.decompose()
    for text in soup.find_all(string=True):
        if type(text) is not NavigableString:
            text.extract()
            continue
        text.replace_with(NavigableString(re.sub(r"\s+", " ", text)))
    for line_break in soup.find_all("br"):
        line_break.replace_with("\n")
    for block in soup.find_all(BLOCKS):
        block.append("\n")
    return soup


def page_facts(html: bytes, name: str = "") -> PageFacts:
    soup = readable(html)
    headings = soup.find_all(HEADINGS)
    session = _session(headings, name)
    scopes = [headings] if session is None else [_under(headings, session), _outside_sessions(headings, session)]
    audiences = next((found for scope in scopes if (found := _audiences(scope, name))), [])
    charges = next((found for scope in scopes if any(found := _charges(scope))), (set(), {}))
    return PageFacts(
        audience=_one_audience(audiences),
        fee=_one_fee(*charges),
        categories=[span.get_text(strip=True) for span in soup.select("p.ecategory span")],
    )


def _only_section(html: bytes, labels: re.Pattern[str]) -> tuple[str, ...]:
    found = [section for same in _sections(readable(html).find_all(HEADINGS), labels).values() for section in same]
    return found[0].lines if len(found) == 1 and not found[0].split else ()


def page_venue(html: bytes) -> str | None:
    lines = _only_section(html, VENUE_LABEL)
    if len(lines) != 1 or len(lines[0]) > MAX_VENUE_CHARS or VENUE_ELSEWHERE.search(lines[0]):
        return None
    return lines[0]


def _held_on(text: str) -> date | None:
    match = HELD_ON.fullmatch(re.sub(r"\s", "", unicodedata.normalize("NFKC", text)))
    if not match:
        return None
    try:
        day = date(int(match["year"] or 2018 + int(match["reiwa"])), int(match["month"]), int(match["day"]))
    except ValueError:
        return None
    return day if match["weekday"] in (None, WEEKDAYS[day.weekday()]) else None


def page_hours(html: bytes) -> tuple[date, str] | None:
    held_on = _held_on(" ".join(_only_section(html, HELD_ON_LABEL)))
    hours = " ".join(_only_section(html, HOURS_LABEL))
    return (held_on, hours) if held_on and hours else None


def _facts_of(_url: str, html: bytes) -> PageFacts:
    return page_facts(html)


def on_the_same_site(url: str, site: str) -> bool:
    return urlsplit(url).netloc == urlsplit(site).netloc


def read_pages[T](
    fetcher: PoliteFetcher, urls: Sequence[str], site: str, read: Callable[[str, bytes], T] = _facts_of
) -> dict[str, T | None]:
    pages: dict[str, T | None] = dict.fromkeys(urls)
    failures = 0
    for url in pages:
        if not on_the_same_site(url, site):
            continue
        try:
            document = fetcher.get(url)
            pages[url] = None if led_elsewhere(document) else read(url, document.body)
            failures = 0
        except Exception as error:
            log.warning("skip %s: %r", url, error)
            if page_gone(error):
                continue
            failures += 1
            if failures >= FAILURES_BEFORE_STOPPING:
                log.warning("stop reading event pages of %s", site)
                break
    return pages


def fee_is_free(fee: str | None) -> bool | None:
    text = re.sub(r"[\s,]", "", unicodedata.normalize("NFKC", fee or ""))
    if AMOUNT.search(text):
        return False
    return True if FREE.fullmatch(text) else None


def with_facts(record: EventRecord, facts: PageFacts | None) -> EventRecord:
    if facts is None:
        return record.model_copy(update={"flags": [*record.flags, PAGE_UNREAD]})
    audiences = [facts["audience"]] if facts["audience"] else []
    evidence = {"audiences": facts["audience"], "fee_text": facts["fee"]}
    return record.model_copy(
        update={
            "audiences": audiences,
            "fee_text": facts["fee"],
            "is_free": fee_is_free(facts["fee"]),
            "category_slug": category_from_city(facts["categories"], record.name, audiences),
            "flags": [*record.flags, PAGE_READ],
            "evidence": {**record.evidence, **{key: value for key, value in evidence.items() if value}},
        }
    )
