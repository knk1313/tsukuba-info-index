from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Literal, Protocol

from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.records import Record

EVENT_PICKS_SLUG = "event-picks"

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


class Adapter(Protocol):
    spec: SourceSpec

    def fetch(self, fetcher: PoliteFetcher) -> Sequence[FetchResult]: ...

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]: ...
