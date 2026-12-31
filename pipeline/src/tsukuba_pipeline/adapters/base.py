from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Literal, Protocol

from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.records import BloomRecord, Record

EVENT_PICKS_SLUG = "event-picks"
HALL_SCHEDULE_SLUG = "tsukuba-cultural-foundation"
KEEPS_ITS_OWN_FACTS = (HALL_SCHEDULE_SLUG, EVENT_PICKS_SLUG)


def standing(slugs: Iterable[str]) -> int:
    return max((KEEPS_ITS_OWN_FACTS.index(slug) + 1 for slug in slugs if slug in KEEPS_ITS_OWN_FACTS), default=0)


def japan_today() -> date:
    return datetime.now(timezone(timedelta(hours=9))).date()


FetchMethod = Literal["csv", "xlsx", "json", "rss", "html", "pdf", "manual"]


@dataclass(frozen=True)
class SourceSpec:
    slug: str
    name: str
    url: str
    fetch_method: FetchMethod
    license: str
    attribution: str
    commercial_use: Literal["allowed", "not_allowed", "unknown"]
    permission_required: bool
    fetch_interval: timedelta
    open_data: bool
    notes: str | None = None


@dataclass(frozen=True)
class ExtractContext:
    today: date


class PermanentExtractError(Exception):
    pass


@dataclass(frozen=True)
class FetchFailure:
    url: str
    message: str


class FetchedDocuments(list[FetchResult]):
    def __init__(self, documents: Sequence[FetchResult] = (), failures: Sequence[FetchFailure] = ()) -> None:
        super().__init__(documents)
        self.failures = list(failures)


class BloomReports(list[BloomRecord]):
    def __init__(self, reports: Iterable[BloomRecord], since: date) -> None:
        super().__init__(reports)
        self.since = since


class Adapter(Protocol):
    spec: SourceSpec

    def fetch(self, fetcher: PoliteFetcher) -> Sequence[FetchResult]: ...

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record | BloomRecord]: ...
