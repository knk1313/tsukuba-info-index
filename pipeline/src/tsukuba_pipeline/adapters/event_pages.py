import logging
import re
import unicodedata
from collections.abc import Mapping, Sequence
from copy import copy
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
HEADINGS = ("h1", "h2", "h3", "h4", "h5", "h6", "dt")
BLOCKS = ("p", "li", "div", "dd", "tr")
AMOUNT = re.compile(r"[1-9]\d*[百千万]*円|[¥\\][1-9]")
FREE = re.compile(
    r"((参加|入場|観覧|受講|鑑賞)[費料]?は?)?(無料|0円)(です)?。?"
    r"(\(((事前)?(申込み?|予約)(不要|制)|要(申込み?|予約)|(傷害)?保険は主催者側?[がで](加入|負担))\))?"
)
MAX_AUDIENCE_CHARS = 80
MAX_FIRST_LINE_CHARS = 60
MAX_FEE_CHARS = 120
MIN_SESSION_NAME_CHARS = 8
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


def _sections(soup: BeautifulSoup, labels: re.Pattern[str]) -> dict[str, set[Section]]:
    found: dict[str, set[Section]] = {}
    for heading in soup.find_all(HEADINGS):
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


def _names_term(label: str, name: str) -> bool:
    term = name_key(re.sub(r"参加対象者$|令和\d+年度", "", unicodedata.normalize("NFKC", label)))
    return bool(term) and term in name_key(name)


def _page_audience(soup: BeautifulSoup, name: str) -> str | None:
    sections = _sections(soup, AUDIENCE_LABEL)
    of_term = {
        label: found for label, found in sections.items() if label.endswith("参加対象者") and _names_term(label, name)
    }
    values = {section.lines for found in (of_term or sections).values() for section in found if section.lines}
    return audience_text(values.pop()) if len(values) == 1 else None


def _page_fee(soup: BeautifulSoup) -> str | None:
    fees = {section for found in _sections(soup, FEE_LABEL).values() for section in found}
    extras = _sections(soup, EXTRA_CHARGE_LABEL)
    every = [*fees, *(section for found in extras.values() for section in found)]
    if len(fees) > 1 or any(len(found) > 1 for found in extras.values()) or any(section.split for section in every):
        return None
    texts = [" ".join(section.lines) for section in fees]
    texts += [f"{label}：{' '.join(section.lines)}" for label, found in extras.items() for section in found]
    whole = " ".join(texts)
    return whole if whole and len(whole) <= MAX_FEE_CHARS else None


def name_key(text: str) -> str:
    return re.sub(r"[\W_]", "", unicodedata.normalize("NFKC", text))


def _session(soup: BeautifulSoup, name: str) -> BeautifulSoup | None:
    wanted = name_key(name)
    found = []
    for heading in soup.find_all(["h2", "h3", "h4", "h5"]):
        key = name_key(heading.get_text())
        if len(key) >= MIN_SESSION_NAME_CHARS and key in wanted:
            found.append(heading)
    if len(found) != 1:
        return None
    session = BeautifulSoup("", "lxml")
    for sibling in found[0].find_next_siblings():
        if sibling.name in HEADINGS and _level(sibling) <= _level(found[0]):
            break
        session.append(copy(sibling))
    return session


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


def _facts(soup: BeautifulSoup, name: str) -> PageFacts:
    return PageFacts(
        audience=_page_audience(soup, name),
        fee=_page_fee(soup),
        categories=[span.get_text(strip=True) for span in soup.select("p.ecategory span")],
    )


def page_facts(html: bytes, name: str | None = None) -> PageFacts:
    soup = readable(html)
    session = _session(soup, name) if name else None
    if session is not None:
        facts = _facts(session, name or "")
        if facts["audience"] or facts["fee"]:
            return facts
    return _facts(soup, name or "")


def read_pages(
    fetcher: PoliteFetcher, urls: Sequence[str], site: str, names: Mapping[str, str] | None = None
) -> dict[str, PageFacts | None]:
    pages: dict[str, PageFacts | None] = dict.fromkeys(urls)
    failures = 0
    for url in pages:
        if urlsplit(url).netloc != urlsplit(site).netloc:
            continue
        try:
            document = fetcher.get(url)
            pages[url] = None if led_elsewhere(document) else page_facts(document.body, (names or {}).get(url))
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


def with_page_facts(record: EventRecord, pages: Mapping[str, PageFacts | None]) -> EventRecord:
    return with_facts(record, pages.get(record.source_url))


def with_facts(record: EventRecord, facts: PageFacts | None) -> EventRecord:
    if facts is None:
        return record.model_copy(update={"flags": [*record.flags, PAGE_UNREAD]})
    evidence = {"audiences": facts["audience"], "fee_text": facts["fee"]}
    return record.model_copy(
        update={
            "audiences": [facts["audience"]] if facts["audience"] else [],
            "fee_text": facts["fee"],
            "is_free": fee_is_free(facts["fee"]),
            "category_slug": category_from_city(facts["categories"], record.name),
            "flags": [*record.flags, PAGE_READ],
            "evidence": {**record.evidence, **{key: value for key, value in evidence.items() if value}},
        }
    )
