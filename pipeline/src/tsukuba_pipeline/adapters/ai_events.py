import logging
import re
import warnings
import xml.etree.ElementTree as ElementTree
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, replace
from datetime import date, timedelta
from typing import Literal
from urllib.parse import urldefrag, urljoin, urlsplit

import httpx
from bs4 import BeautifulSoup, XMLParsedAsHTMLWarning

from tsukuba_pipeline.adapters.base import (
    ExtractContext,
    FetchedDocuments,
    FetchFailure,
    PermanentExtractError,
    SourceSpec,
    japan_today,
)
from tsukuba_pipeline.adapters.event_checks import CheckedEvent, event_checks, marked, with_check
from tsukuba_pipeline.extract_ai import (
    PROMPT_VERSION,
    AIBudget,
    PageModel,
    page_text,
    too_long,
    verify,
)
from tsukuba_pipeline.http import FetchResult, PoliteFetcher, RobotsDisallowed
from tsukuba_pipeline.records import Record
from tsukuba_pipeline.summarize import SUMMARY_PROMPT_VERSION, SummaryModel, attach_summary

warnings.filterwarnings("ignore", category=XMLParsedAsHTMLWarning)

log = logging.getLogger(__name__)

SITE_FACTS_LICENSE = "公式サイト（事実とリンクだけを使う）"


class PageTooLong(PermanentExtractError):
    pass


def page_gone(error: Exception) -> bool:
    if isinstance(error, RobotsDisallowed):
        return True
    if isinstance(error, httpx.HTTPStatusError):
        status = error.response.status_code
        return 400 <= status < 500 and status not in (408, 429)
    return False


def led_elsewhere(document: FetchResult) -> bool:
    return document.final_url is not None and urlsplit(document.final_url).path != urlsplit(document.url).path


def rss_links(body: bytes) -> list[str]:
    root = ElementTree.fromstring(body)
    links = [item.findtext("link") for item in root.iter("item")]
    links += [
        link.get("href")
        for entry in root.iter("{http://www.w3.org/2005/Atom}entry")
        for link in entry.iter("{http://www.w3.org/2005/Atom}link")
    ]
    return [link.strip() for link in links if link and link.strip()]


def html_links(body: bytes, base_url: str) -> list[str]:
    soup = BeautifulSoup(body, "lxml")
    for tag in soup(["nav", "header", "footer"]):
        tag.decompose()
    main = soup.find("main") or soup.find(id=re.compile(r"^(main|contents?|tmp_contents)$", re.I)) or soup
    return [urljoin(base_url, a["href"]) for a in main.find_all("a", href=True)]


def select_links(links: Sequence[str], host: str, include: str | None, exclude: str | None, limit: int) -> list[str]:
    chosen: list[str] = []
    for link in links:
        url, _ = urldefrag(link)
        parts = urlsplit(url)
        if parts.scheme not in ("http", "https") or parts.netloc != host:
            continue
        if not parts.path.endswith(".html"):
            continue
        if include and not re.search(include, url):
            continue
        if exclude and re.search(exclude, url):
            continue
        if url not in chosen:
            chosen.append(url)
        if len(chosen) >= limit:
            break
    return chosen


@dataclass(frozen=True)
class AIEventAdapter:
    spec: SourceSpec
    city_slug: str
    listing_url: str
    listing_kind: Literal["rss", "html"]
    include: str | None = None
    exclude: str | None = None
    max_pages: int = 40
    known_pages: tuple[str, ...] = ()
    model: PageModel | None = None
    budget: AIBudget | None = None
    summary_model: SummaryModel | None = None
    method: str = "ai"
    prompt_version: str = PROMPT_VERSION
    checks: Mapping[str, CheckedEvent] | None = None
    month_url: str | None = None
    months_ahead: int = 2
    today: Callable[[], date] = japan_today

    def bind(self, model: PageModel, budget: AIBudget, summary_model: SummaryModel | None = None) -> "AIEventAdapter":
        prompt_version = self.prompt_version if summary_model is None else f"{PROMPT_VERSION}+{SUMMARY_PROMPT_VERSION}"
        return replace(self, model=model, budget=budget, summary_model=summary_model, prompt_version=prompt_version)

    def with_known_pages(self, urls: Sequence[str]) -> "AIEventAdapter":
        return replace(self, known_pages=tuple(urls))

    @property
    def corrections(self) -> Mapping[str, CheckedEvent]:
        return event_checks() if self.checks is None else self.checks

    @property
    def model_name(self) -> str | None:
        return self.model.model if self.model else None

    def month_listing_urls(self) -> list[str]:
        if self.month_url is None:
            return []
        today = self.today()
        months = [today.year * 12 + today.month - 1 + ahead for ahead in range(1, self.months_ahead + 1)]
        return [self.month_url.format(year=month // 12, month=month % 12 + 1) for month in months]

    def fetch(self, fetcher: PoliteFetcher) -> Sequence[FetchResult]:
        listing = fetcher.get(self.listing_url)
        links = rss_links(listing.body) if self.listing_kind == "rss" else html_links(listing.body, self.listing_url)
        host = urlsplit(self.listing_url).netloc
        documents = FetchedDocuments([listing])
        listed = select_links(links, host, self.include, self.exclude, self.max_pages)
        for month_url in self.month_listing_urls():
            try:
                month = fetcher.get(month_url)
                if not led_elsewhere(month):
                    links = html_links(month.body, month_url)
                    listed += select_links(links, host, self.include, self.exclude, self.max_pages)
            except Exception as error:
                log.warning("skip %s: %r", month_url, error)
                if not page_gone(error):
                    documents.failures.append(FetchFailure(url=month_url, message=repr(error)))
        corrections = self.corrections
        known = select_links(self.known_pages, host, None, None, len(self.known_pages))
        for url in dict.fromkeys(listed + known):
            try:
                document = fetcher.get(url)
                if url in listed or not led_elsewhere(document):
                    documents.append(marked(document, corrections))
            except Exception as error:
                log.warning("skip %s: %r", url, error)
                if url in listed and not page_gone(error):
                    documents.failures.append(FetchFailure(url=url, message=repr(error)))
        return documents

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        if document.url == self.listing_url:
            return []
        if self.model is None or self.budget is None:
            raise RuntimeError("AI adapter is not bound to a model")
        text = page_text(document.body)
        if too_long(text):
            raise PageTooLong(f"{document.url}: {len(text)} characters")
        self.budget.take()
        page = self.model.extract(text, document.url)
        verified = verify(page, text, document.url, self.city_slug, context.today)
        if verified.record is None:
            log.info("skip %s: %s", document.url, verified.skipped_reason)
            return []
        record = attach_summary(verified.record, text, self.summary_model)
        return [with_check(record, text, self.corrections.get(document.url))]


def _spec(slug: str, name: str, url: str, attribution: str, method: Literal["rss", "html"], notes: str) -> SourceSpec:
    return SourceSpec(
        slug=slug,
        name=name,
        url=url,
        fetch_method=method,
        license=SITE_FACTS_LICENSE,
        attribution=attribution,
        commercial_use="allowed",
        permission_required=False,
        fetch_interval=timedelta(days=1),
        open_data=False,
        notes=notes,
    )


FACTS_NOTE = "記事からAIで事実（名称、開催日、会場、料金）だけを取り出す。本文は使わない"

AI_EVENT_ADAPTERS: tuple[AIEventAdapter, ...] = (
    AIEventAdapter(
        spec=_spec(
            "ushiku-events",
            "牛久市 イベント情報",
            "https://www.city.ushiku.lg.jp/news.php?type=1",
            "牛久市ホームページ「イベント情報」",
            "rss",
            FACTS_NOTE,
        ),
        city_slug="ushiku",
        listing_url="https://www.city.ushiku.lg.jp/rss.php?mode=news&type=1",
        listing_kind="rss",
    ),
    AIEventAdapter(
        spec=_spec(
            "shimotsuma-events",
            "下妻市 イベント情報",
            "https://www.city.shimotsuma.lg.jp/cal.php",
            "下妻市ホームページ「イベント情報」",
            "rss",
            FACTS_NOTE,
        ),
        city_slug="shimotsuma",
        listing_url="https://www.city.shimotsuma.lg.jp/rss.php?mode=news&type=1",
        listing_kind="rss",
    ),
    AIEventAdapter(
        spec=_spec(
            "tsuchiura-events",
            "土浦市 イベント情報",
            "https://www.city.tsuchiura.lg.jp/news.php?type=7",
            "土浦市ホームページ「イベント情報」",
            "rss",
            FACTS_NOTE,
        ),
        city_slug="tsuchiura",
        listing_url="https://www.city.tsuchiura.lg.jp/rss.php?mode=news&type=7",
        listing_kind="rss",
    ),
    AIEventAdapter(
        spec=_spec(
            "ami-news",
            "阿見町 新着情報",
            "https://www.town.ami.lg.jp/",
            "阿見町ホームページ「新着情報」",
            "rss",
            FACTS_NOTE + "。イベント以外の記事はAIが除く",
        ),
        city_slug="ami",
        listing_url="https://www.town.ami.lg.jp/rss/rss.xml",
        listing_kind="rss",
    ),
    AIEventAdapter(
        spec=_spec(
            "toride-events",
            "取手市 イベントカレンダー",
            "https://www.city.toride.ibaraki.jp/cgi-bin/event_cal_multi/calendar.cgi?type=2",
            "取手市ホームページ「イベントカレンダー」",
            "html",
            FACTS_NOTE,
        ),
        city_slug="toride",
        listing_url="https://www.city.toride.ibaraki.jp/cgi-bin/event_cal_multi/calendar.cgi?type=2",
        listing_kind="html",
        include=r"/event/",
        exclude=r"calendar\.cgi|/shimin-sodan/",
        month_url=(
            "https://www.city.toride.ibaraki.jp/cgi-bin/event_cal_multi/calendar.cgi?type=2&year={year}&month={month}"
        ),
    ),
    AIEventAdapter(
        spec=_spec(
            "ryugasaki-events",
            "龍ケ崎市 イベントカレンダー",
            "https://www.city.ryugasaki.ibaraki.jp/event/calendar/list_calendar.html",
            "龍ケ崎市ホームページ「イベントカレンダー」",
            "html",
            FACTS_NOTE,
        ),
        city_slug="ryugasaki",
        listing_url="https://www.city.ryugasaki.ibaraki.jp/event/calendar/list_calendar.html",
        listing_kind="html",
        exclude=r"list_calendar|/index\.html$",
        month_url="https://www.city.ryugasaki.ibaraki.jp/event/calendar/list_calendar{year}{month:02d}.html",
    ),
)
