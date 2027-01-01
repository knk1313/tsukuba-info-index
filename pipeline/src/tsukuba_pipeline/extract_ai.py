import re
import unicodedata
import warnings
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date, time
from importlib.resources import files
from typing import Literal, Protocol

from bs4 import BeautifulSoup, XMLParsedAsHTMLWarning
from pydantic import BaseModel, ConfigDict

from tsukuba_pipeline.adapters.base import PermanentExtractError
from tsukuba_pipeline.municipalities import held_in
from tsukuba_pipeline.records import EventRecord, Occurrence

warnings.filterwarnings("ignore", category=XMLParsedAsHTMLWarning)

PROMPT_VERSION = "event-v1"
MAX_TEXT_CHARS = 40_000
MAX_OUTPUT_TOKENS = 16_000

SYSTEM_PROMPT = (files("tsukuba_pipeline") / "prompts" / f"{PROMPT_VERSION}.md").read_text(encoding="utf-8")


class EvidencedText(BaseModel):
    model_config = ConfigDict(extra="forbid")
    value: str | None
    evidence: str | None


class EvidencedBool(BaseModel):
    model_config = ConfigDict(extra="forbid")
    value: bool | None
    evidence: str | None


class AIOccurrence(BaseModel):
    model_config = ConfigDict(extra="forbid")
    starts_on: str
    ends_on: str
    start_time: str | None
    end_time: str | None
    evidence: str


class AIEventStatus(BaseModel):
    model_config = ConfigDict(extra="forbid")
    value: Literal["scheduled", "cancelled", "postponed", "unknown"]
    evidence: str | None


class AIEventPage(BaseModel):
    model_config = ConfigDict(extra="forbid")
    is_event: bool
    is_event_reason: str
    name: EvidencedText
    occurrences: list[AIOccurrence]
    event_status: AIEventStatus
    venue_name: EvidencedText
    address: EvidencedText
    fee_text: EvidencedText
    is_free: EvidencedBool
    organizer_name: EvidencedText
    application_url: EvidencedText


class PageModel(Protocol):
    model: str

    def extract(self, page_text: str, page_url: str) -> AIEventPage: ...


def normalize(text: str) -> str:
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", text))


def page_text(html: bytes) -> str:
    soup = BeautifulSoup(html, "lxml")
    for tag in soup(["script", "style", "noscript", "nav", "header", "footer", "form"]):
        tag.decompose()
    main = (
        soup.find("main")
        or soup.find(id=re.compile(r"^(main|contents?|tmp_contents)$", re.I))
        or soup.find(class_=re.compile(r"^(main|contents?)$", re.I))
        or soup.body
        or soup
    )
    lines = [line.strip() for line in main.get_text("\n").splitlines()]
    return "\n".join(line for line in lines if line)


def _date(text: str) -> date | None:
    try:
        return date.fromisoformat(text)
    except ValueError:
        return None


def _time(text: str | None) -> time | None:
    if not text:
        return None
    try:
        return time.fromisoformat(text)
    except ValueError:
        return None


MONTH_OR_DAY = re.compile(r"(?<!\d)(\d{1,2})(?:(月)|日(?!間|前|後|以内|目))")


def _days_in_words(text: str) -> set[tuple[int, int]]:
    days: set[tuple[int, int]] = set()
    month: int | None = None
    for number, is_month in MONTH_OR_DAY.findall(text):
        if is_month:
            month = int(number)
        elif month is not None:
            days.add((month, int(number)))
    return days


def _date_in_evidence(day: date, evidence: str) -> bool:
    text = normalize(evidence)
    if (day.month, day.day) in _days_in_words(text):
        return True
    month_day = re.compile(rf"(?<!\d)0?{day.month}(月|/|\.|-)0?{day.day}(?!\d)")
    return bool(month_day.search(text))


def sessions_in_order(occurrences: Iterable[Occurrence]) -> list[Occurrence]:
    sessions: dict[tuple[date, date, time | None], Occurrence] = {}
    for o in occurrences:
        sessions.setdefault((o.starts_on, o.ends_on, o.start_time), o)
    return sorted(sessions.values(), key=lambda o: (o.starts_on, o.ends_on, o.start_time or time.max))


@dataclass
class Verified:
    record: EventRecord | None
    mismatches: list[str] = field(default_factory=list)
    skipped_reason: str | None = None


def verify(page: AIEventPage, source_text: str, url: str, city_slug: str, today: date) -> Verified:
    if not page.is_event:
        return Verified(record=None, skipped_reason=f"not an event: {page.is_event_reason}")
    haystack = normalize(source_text)
    mismatches: list[str] = []
    evidence: dict[str, str] = {}

    def checked(name: str, value, quote: str | None):
        if value is None:
            return None
        if not quote or normalize(quote) not in haystack:
            mismatches.append(name)
            return None
        evidence[name] = quote
        return value

    name = checked("name", page.name.value, page.name.evidence)
    if name is None:
        return Verified(record=None, skipped_reason="name is not written on the page", mismatches=mismatches)
    occurrences: list[Occurrence] = []
    for index, item in enumerate(page.occurrences):
        begin, end = _date(item.starts_on), _date(item.ends_on)
        label = f"occurrences[{index}]"
        if begin is None or end is None or end < begin:
            mismatches.append(label)
            continue
        if normalize(item.evidence) not in haystack or not _date_in_evidence(begin, item.evidence):
            mismatches.append(label)
            continue
        evidence[label] = item.evidence
        occurrences.append(
            Occurrence(starts_on=begin, ends_on=end, start_time=_time(item.start_time), end_time=_time(item.end_time))
        )
    future = sessions_in_order(o for o in occurrences if o.ends_on >= today)
    if occurrences and not future:
        return Verified(record=None, skipped_reason="all dates are past", mismatches=mismatches)
    status = page.event_status.value
    if status in ("cancelled", "postponed"):
        status = checked("event_status", status, page.event_status.evidence) or "unknown"
    venue = checked("venue_name", page.venue_name.value, page.venue_name.evidence)
    address = checked("address", page.address.value, page.address.evidence)
    city, outside = held_in(city_slug, address, venue)
    record = EventRecord(
        external_key=url,
        source_url=url,
        name=name,
        city_slug=city,
        source_city_slug=city_slug,
        occurrences=future,
        event_status=status,
        venue_name=venue,
        address=address,
        fee_text=checked("fee_text", page.fee_text.value, page.fee_text.evidence),
        is_free=checked("is_free", page.is_free.value, page.is_free.evidence),
        organizer_name=checked("organizer_name", page.organizer_name.value, page.organizer_name.evidence),
        application_url=checked("application_url", page.application_url.value, page.application_url.evidence),
        official_url=url,
        evidence=evidence,
        flags=[*(f"evidence_mismatch:{m}" for m in mismatches), *outside],
    )
    return Verified(record=record, mismatches=mismatches)


class ClaudePageModel:
    def __init__(self, client, model: str, effort: str = "medium", budget: "AIBudget | None" = None) -> None:
        self.client = client
        self.model = model
        self.effort = effort
        self.budget = budget

    def extract(self, page_text: str, page_url: str) -> AIEventPage:
        if self.budget is not None:
            self.budget.check_cost()
        response = self.client.beta.messages.parse(
            model=self.model,
            max_tokens=MAX_OUTPUT_TOKENS,
            system=SYSTEM_PROMPT,
            messages=[{"role": "user", "content": f"ページのURL: {page_url}\n\n<page>\n{page_text}\n</page>"}],
            output_config={"effort": self.effort},
            output_format=AIEventPage,
        )
        if self.budget is not None:
            self.budget.charge(self.model, response.usage)
        if response.stop_reason == "refusal":
            category = response.stop_details.category if response.stop_details else None
            raise RefusedError(f"model declined the page (category={category})")
        if response.stop_reason == "max_tokens" or response.parsed_output is None:
            raise ExtractionFailed(f"no parsed output (stop_reason={response.stop_reason})")
        return response.parsed_output


class RefusedError(PermanentExtractError):
    pass


class ExtractionFailed(PermanentExtractError):
    pass


class BudgetExceeded(Exception):
    pass


PRICE_PER_MILLION_TOKENS = {
    "claude-haiku-5-5": (0.10, 0.50),
    "claude-sonnet-5-5": (2.00, 10.00),
}


def call_cost(model: str, usage) -> float:
    input_price, output_price = PRICE_PER_MILLION_TOKENS.get(model) or max(PRICE_PER_MILLION_TOKENS.values())
    return (usage.input_tokens * input_price + usage.output_tokens * output_price) / 1_000_000


class UsageLedger(Protocol):
    def spent_today(self) -> float: ...

    def record(self, model: str, input_tokens: int, output_tokens: int, cost_usd: float) -> None: ...


@dataclass
class AIBudget:
    limit: int
    used: int = 0
    cost_limit_usd: float | None = None
    spent_usd: float = 0.0
    daily_limit_usd: float | None = None
    ledger: UsageLedger | None = None

    def check_cost(self) -> None:
        if self.cost_limit_usd is not None and self.spent_usd >= self.cost_limit_usd:
            raise BudgetExceeded(f"AI cost limit ${self.cost_limit_usd} reached (spent ${self.spent_usd:.4f})")
        if self.daily_limit_usd is not None and self.ledger is not None:
            spent_today = self.ledger.spent_today()
            if spent_today >= self.daily_limit_usd:
                raise BudgetExceeded(f"AI daily limit ${self.daily_limit_usd} reached (spent today ${spent_today:.4f})")

    def charge(self, model: str, usage) -> None:
        cost = call_cost(model, usage)
        self.spent_usd += cost
        if self.ledger is not None:
            self.ledger.record(model, usage.input_tokens, usage.output_tokens, cost)

    def take(self) -> None:
        if self.used >= self.limit:
            raise BudgetExceeded(f"AI document limit {self.limit} reached")
        self.check_cost()
        self.used += 1


def too_long(text: str) -> bool:
    return len(text) > MAX_TEXT_CHARS
