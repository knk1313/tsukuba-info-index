import hashlib
import json
import logging
from collections.abc import Mapping
from dataclasses import replace
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from tsukuba_pipeline.extract_ai import normalize
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.records import EventRecord

log = logging.getLogger(__name__)

DATA_FILE = Path(__file__).with_name("event_checks.json")
SUMMARY_FLAGS = ("summary_rejected:", "summary_failed")


Written = Annotated[str, Field(min_length=1)]


class CheckedFact[Value](BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, strict=True)

    value: Value
    words: list[Written] = Field(min_length=1)


class CheckedEvent(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    url: str = Field(pattern=r"^https://")
    checked_at: AwareDatetime
    summary: CheckedFact[Written] | None = None
    venue_name: CheckedFact[Written] | None = None
    fee_text: CheckedFact[Written] | None = None
    is_free: CheckedFact[bool] | None = None
    audiences: CheckedFact[Annotated[list[Written], Field(min_length=1)]] | None = None

    @property
    def facts(self) -> dict[str, CheckedFact]:
        return {
            name: fact
            for name in ("summary", "venue_name", "fee_text", "is_free", "audiences")
            if (fact := getattr(self, name)) is not None
        }

    @model_validator(mode="after")
    def _usable(self) -> "CheckedEvent":
        if not self.facts:
            raise ValueError(f"直す項目がない: {self.url}")
        if self.fee_text and self.is_free is None:
            raise ValueError(f"料金を直すときは、無料かどうかも書く: {self.url}")
        if self.checked_at > datetime.now(UTC):
            raise ValueError(f"checked_atが未来の日時になっている: {self.url}")
        return self

    @property
    def digest(self) -> str:
        return hashlib.sha256(self.model_dump_json().encode()).hexdigest()[:16]


def parse_event_checks(body: bytes) -> dict[str, CheckedEvent]:
    checks = [CheckedEvent.model_validate(entry) for entry in json.loads(body)]
    if len({check.url for check in checks}) != len(checks):
        raise ValueError("同じurlの催しがある")
    return {check.url: check for check in checks}


def event_checks() -> dict[str, CheckedEvent]:
    return parse_event_checks(DATA_FILE.read_bytes())


def marked(document: FetchResult, checks: Mapping[str, CheckedEvent]) -> FetchResult:
    check = checks.get(document.url)
    if check is None:
        return document
    return replace(document, body=document.body + f"\n<!-- event-check {check.digest} -->".encode())


def with_check(record: EventRecord, page_text: str, check: CheckedEvent | None) -> EventRecord:
    if check is None:
        return record
    haystack = normalize(page_text)
    update: dict[str, object] = {}
    evidence = dict(record.evidence)
    for name, fact in check.facts.items():
        missing = [words for words in fact.words if normalize(words) not in haystack]
        if missing:
            log.warning("checked %s of %s is no longer on the page: %s", name, check.url, missing)
            continue
        update[name] = fact.value
        evidence[name] = " / ".join(fact.words)
    settled = {f"evidence_mismatch:{name}" for name in update}
    flags = [
        flag
        for flag in record.flags
        if flag not in settled and not ("summary" in update and flag.startswith(SUMMARY_FLAGS))
    ]
    return record.model_copy(update={**update, "evidence": evidence, "flags": flags})
