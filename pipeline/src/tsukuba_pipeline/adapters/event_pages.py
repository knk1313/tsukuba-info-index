import logging
import re
import unicodedata
from collections.abc import Mapping, Sequence
from typing import TypedDict
from urllib.parse import urlsplit

from bs4 import BeautifulSoup, NavigableString, Tag

from tsukuba_pipeline.event_categories import category_from_city
from tsukuba_pipeline.http import PoliteFetcher
from tsukuba_pipeline.reconcile import PAGE_UNREAD
from tsukuba_pipeline.records import EventRecord

log = logging.getLogger(__name__)

AUDIENCE_LABELS = frozenset({"対象", "対象者", "参加資格"})
FEE_LABELS = frozenset({"参加費", "参加料", "費用", "料金", "受講料", "入場料", "観覧料", "鑑賞料"})
HEADINGS = ("h1", "h2", "h3", "h4", "dt")
BLOCKS = ("p", "li", "div", "dd", "tr")
MAX_AUDIENCE_CHARS = 80
MAX_FIRST_LINE_CHARS = 60
MAX_FEE_CHARS = 120
FAILURES_BEFORE_STOPPING = 3


class PageFacts(TypedDict):
    audience: str | None
    fee: str | None
    categories: list[str]


def _lines(parts: Sequence[Tag]) -> tuple[str, ...]:
    text = "\n".join(part.get_text("") for part in parts)
    return tuple(line for line in (" ".join(raw.split()) for raw in text.split("\n")) if line)


def _labelled(soup: BeautifulSoup, labels: frozenset[str]) -> tuple[str, ...]:
    values: set[tuple[str, ...]] = set()
    for heading in soup.find_all(HEADINGS):
        if "".join(heading.get_text().split()) not in labels:
            continue
        parts: list[Tag] = []
        for sibling in heading.find_next_siblings():
            if sibling.name in HEADINGS:
                break
            parts.append(sibling)
        lines = _lines(parts)
        if lines:
            values.add(lines)
    return values.pop() if len(values) == 1 else ()


def _audience(lines: tuple[str, ...]) -> str | None:
    whole = " ".join(lines)
    if len(whole) <= MAX_AUDIENCE_CHARS:
        return whole or None
    if len(lines[0]) > MAX_FIRST_LINE_CHARS or re.match("次の|以下の|下記", lines[0]):
        return None
    return f"{lines[0]}（ほかにも条件あり）"


def _fee(lines: tuple[str, ...]) -> str | None:
    whole = " ".join(lines)
    return whole if whole and len(whole) <= MAX_FEE_CHARS else None


def page_facts(html: bytes) -> PageFacts:
    soup = BeautifulSoup(html, "lxml")
    for text in soup.find_all(string=True):
        text.replace_with(NavigableString(re.sub(r"\s+", " ", text)))
    for line_break in soup.find_all("br"):
        line_break.replace_with("\n")
    for block in soup.find_all(BLOCKS):
        block.append("\n")
    return PageFacts(
        audience=_audience(_labelled(soup, AUDIENCE_LABELS)),
        fee=_fee(_labelled(soup, FEE_LABELS)),
        categories=[span.get_text(strip=True) for span in soup.select("p.ecategory span")],
    )


def read_pages(fetcher: PoliteFetcher, urls: Sequence[str], site: str) -> dict[str, PageFacts | None]:
    pages: dict[str, PageFacts | None] = dict.fromkeys(urls)
    failures = 0
    for url in pages:
        if urlsplit(url).netloc != urlsplit(site).netloc:
            continue
        try:
            pages[url] = page_facts(fetcher.get(url).body)
            failures = 0
        except Exception as error:
            log.warning("skip %s: %r", url, error)
            failures += 1
            if failures >= FAILURES_BEFORE_STOPPING:
                log.warning("stop reading event pages of %s", site)
                break
    return pages


def fee_is_free(fee: str | None) -> bool | None:
    text = unicodedata.normalize("NFKC", fee or "").replace(",", "")
    if re.search(r"[1-9]\d*円", text):
        return False
    if re.search("有料|実費|別途", text):
        return None
    return True if re.match(r"((参加|入場|観覧|受講|鑑賞)[費料]?は?)?無料|0円", text) else None


def with_page_facts(record: EventRecord, pages: Mapping[str, PageFacts | None]) -> EventRecord:
    facts = pages.get(record.source_url)
    if facts is None:
        return record.model_copy(update={"flags": [*record.flags, PAGE_UNREAD]})
    evidence = {"audiences": facts["audience"], "fee_text": facts["fee"]}
    return record.model_copy(
        update={
            "audiences": [facts["audience"]] if facts["audience"] else [],
            "fee_text": facts["fee"],
            "is_free": fee_is_free(facts["fee"]),
            "category_slug": category_from_city(facts["categories"], record.name),
            "evidence": {**record.evidence, **{key: value for key, value in evidence.items() if value}},
        }
    )
