import json
import re
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from tsukuba_pipeline.records import PlaceRecord

DATA_FILE = Path(__file__).with_name("park_facilities.json")
SHOWN_AS_WRITTEN = ("hours_text", "closed_days_text", "conditions_text")


class ParkFacility(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    name: str = Field(pattern=r"^[^。、（）\s]+$")
    count: str | None = Field(default=None, pattern=r"^\d+面$")
    note: str | None = Field(default=None, pattern=r"^[^。（）]+$")

    @property
    def text(self) -> str:
        return f"{self.name}{self.count or ''}{f'（{self.note}）' if self.note else ''}"


class CheckedPark(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    name: str = Field(min_length=1)
    checked_at: AwareDatetime
    facilities: tuple[ParkFacility, ...] = Field(min_length=1)
    free_parking: bool = False
    hours_text: str | None = Field(default=None, min_length=1)
    closed_days_text: str | None = Field(default=None, min_length=1)
    conditions_text: str | None = Field(default=None, min_length=1)
    official_url: str = Field(pattern=r"^https://")
    evidence: dict[str, str]

    @model_validator(mode="after")
    def _traceable(self) -> "CheckedPark":
        stated = {name for name in ("facilities", "free_parking", *SHOWN_AS_WRITTEN) if getattr(self, name)}
        if set(self.evidence) != stated or not all(self.evidence.values()):
            raise ValueError(f"公式ページの語句が、書いた項目と合わない: {self.name}")
        if self.checked_at > datetime.now(UTC):
            raise ValueError(f"checked_atが未来の日時になっている: {self.name}")
        return self

    @property
    def text(self) -> str:
        return f"施設：{'、'.join(facility.text for facility in self.facilities)}"


def parse_park_facilities(body: bytes) -> list[CheckedPark]:
    parks = [CheckedPark.model_validate(entry) for entry in json.loads(body)]
    if len({park.name for park in parks}) != len(parks):
        raise ValueError("同じ名前の公園がある")
    return parks


def _merged(record: PlaceRecord, facts: CheckedPark) -> PlaceRecord:
    access = record.access_text
    if facts.free_parking and re.fullmatch(r"駐車場\d+台", access or ""):
        access = f"{access}（無料）"
    return record.model_copy(
        update={
            **{name: getattr(facts, name) for name in SHOWN_AS_WRITTEN if getattr(facts, name)},
            "summary": "。".join(part for part in (facts.text, record.summary) if part),
            "access_text": access,
            "official_url": facts.official_url,
            "verified_at": facts.checked_at,
            "evidence": {**record.evidence, **facts.evidence},
        }
    )


def with_facilities(records: Sequence[PlaceRecord], parks: Sequence[CheckedPark]) -> list[PlaceRecord]:
    names = [record.name for record in records]
    unmatched = [park.name for park in parks if names.count(park.name) != 1]
    if unmatched:
        raise LookupError(f"park_facilities.jsonの公園が一覧にないか、同じ名前が2つある: {unmatched}")
    by_name = {park.name: park for park in parks}
    return [_merged(record, by_name[record.name]) if record.name in by_name else record for record in records]
