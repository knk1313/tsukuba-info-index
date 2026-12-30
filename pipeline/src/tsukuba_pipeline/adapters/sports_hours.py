import json
import re
import unicodedata
from collections import defaultdict
from collections.abc import Mapping, Sequence
from datetime import UTC, date, datetime
from pathlib import Path

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from tsukuba_pipeline.records import AmenityValue, PlaceRecord

DATA_FILE = Path(__file__).with_name("sports_hours.json")
READ_FROM_PAGE = (
    "name",
    "address",
    "summary",
    "hours_text",
    "closed_days_text",
    "fee_text",
    "reservation_text",
    "conditions_text",
)
LISTED_DESK = re.compile(r"申込先：[^。]+")


def _day(value: date) -> str:
    return f"{value.year}年{value.month}月{value.day}日"


class LongClosure(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    starts_on: date
    ends_on: date
    note: str = Field(min_length=1)
    official_page: str = Field(pattern=r"^https://")
    words: str = Field(min_length=1)
    checked_at: AwareDatetime

    @model_validator(mode="after")
    def _dated(self) -> "LongClosure":
        if self.ends_on < self.starts_on:
            raise ValueError("休館の終わりが始まりより前になっている")
        if self.checked_at > datetime.now(UTC):
            raise ValueError("休館のchecked_atが未来の日時になっている")
        return self

    @property
    def text(self) -> str:
        return f"{_day(self.starts_on)}〜{_day(self.ends_on)}は{self.note}"


class CheckedBooking(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    checked_at: AwareDatetime
    fee_text: str | None = Field(default=None, min_length=1)
    is_free: bool | None = None
    reservation_text: str | None = Field(default=None, min_length=1)
    reservation_rule: str | None = Field(default=None, min_length=1)
    evidence: dict[str, str]

    @model_validator(mode="after")
    def _traceable(self) -> "CheckedBooking":
        if self.reservation_text and self.reservation_rule:
            raise ValueError("予約の文が、置き換える文と足す文の両方にある")
        if self.is_free and self.fee_text:
            raise ValueError("無料の施設に料金がある")
        if not self.stated:
            raise ValueError("料金も予約の方法もない")
        if set(self.evidence) != set(self.stated) or not all(self.evidence.values()):
            raise ValueError(f"公式ページの語句が、書いた項目と合わない: {sorted(self.stated)}")
        if self.checked_at > datetime.now(UTC):
            raise ValueError("料金と予約のchecked_atが未来の日時になっている")
        return self

    @property
    def stated(self) -> dict[str, str | bool]:
        read = {
            "fee_text": self.fee_text,
            "is_free": self.is_free,
            "reservation_text": self.reservation_text or self.reservation_rule,
        }
        return {name: value for name, value in read.items() if value is not None}

    def over(self, listed_reservation: str | None) -> dict[str, str | bool]:
        desk = LISTED_DESK.match(listed_reservation or "")
        if self.reservation_rule and desk:
            return {**self.stated, "reservation_text": f"{desk[0]}。{self.reservation_rule}"}
        return self.stated


class CheckedHours(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    key: str = Field(min_length=1)
    checked_at: AwareDatetime
    name: str | None = None
    address: str | None = None
    summary: str | None = None
    hours_text: str | None = None
    closed_days_text: str | None = None
    fee_text: str | None = None
    reservation_text: str | None = None
    conditions_text: str | None = None
    amenities: dict[str, AmenityValue] = Field(default_factory=dict)
    official_url: str | None = Field(default=None, min_length=1)
    closure: LongClosure | None = None
    booking: CheckedBooking | None = None
    evidence: dict[str, str] = Field(default_factory=dict)

    @model_validator(mode="after")
    def _traceable(self) -> "CheckedHours":
        written = [*(name for name in READ_FROM_PAGE if getattr(self, name)), *self.amenities]
        unproven = [name for name in written if not self.evidence.get(name)]
        if unproven:
            raise ValueError(f"公式ページの語句がない: {self.key} {unproven}")
        if self.closure and not self.closed_days_text:
            raise ValueError(f"長い休館を書くときは、ふだんの休みも要る: {self.key}")
        if self.booking and any(getattr(self, name, None) for name in self.booking.stated):
            raise ValueError(f"料金か予約の文が2か所にある: {self.key}")
        if self.official_url is None and not self.evidence:
            raise ValueError(f"公式ページも根拠もない: {self.key}")
        if self.checked_at > datetime.now(UTC):
            raise ValueError(f"checked_atが未来の日時になっている: {self.key}")
        return self


def parse_sports_hours(body: bytes) -> dict[str, dict[str, CheckedHours]]:
    cities: dict[str, dict[str, CheckedHours]] = {}
    for city, entries in json.loads(body).items():
        checked = [CheckedHours.model_validate(entry) for entry in entries]
        cities[city] = {facts.key: facts for facts in checked}
        if len(cities[city]) != len(checked):
            raise ValueError(f"同じkeyの施設がある: {city}")
    return cities


def with_checked_hours(records: Sequence[PlaceRecord], checked: Mapping[str, CheckedHours]) -> list[PlaceRecord]:
    unmatched = sorted(set(checked) - {record.external_key for record in records})
    if unmatched:
        raise LookupError(f"sports_hours.jsonの施設が一覧にない: {unmatched}")
    return [_merged(record, checked.get(record.external_key)) for record in records]


def _merged(record: PlaceRecord, facts: CheckedHours | None) -> PlaceRecord:
    if facts is None:
        return record
    read = {name: getattr(facts, name) for name in READ_FROM_PAGE if getattr(facts, name)}
    evidence = {**record.evidence, **facts.evidence}
    if facts.closure:
        read["closed_days_text"] = f"{facts.closure.text}。{facts.closed_days_text}"
        evidence["closure"] = f"{facts.closure.words}（{facts.closure.official_page}）"
    if facts.booking:
        read.update(facts.booking.over(record.reservation_text))
        evidence.update(facts.booking.evidence)
    return record.model_copy(
        update={
            **read,
            "amenities": {**record.amenities, **facts.amenities},
            "official_url": facts.official_url or record.official_url,
            "verified_at": facts.checked_at,
            "evidence": evidence,
        }
    )


def _plain(name: str) -> str:
    return re.sub(r"\s", "", unicodedata.normalize("NFKC", name))


def _without_listed_closing_days(record: PlaceRecord, facts: CheckedHours | None) -> PlaceRecord:
    if facts is None or facts.closed_days_text is None or record.hours_text is None:
        return record
    return record.model_copy(update={"hours_text": re.sub("。[^。]*休$", "", record.hours_text)})


def with_hours_checked_by_name(
    records: Sequence[PlaceRecord], checked: Mapping[str, CheckedHours]
) -> list[PlaceRecord]:
    listed = defaultdict(list)
    for record in records:
        listed[_plain(record.name)].append(record.external_key)
    unmatched = sorted(name for name in checked if len(listed[_plain(name)]) != 1)
    if unmatched:
        raise LookupError(f"sports_hours.jsonの施設が一覧にないか、同じ名前が2つある: {unmatched}")
    by_key = {listed[_plain(name)][0]: facts for name, facts in checked.items()}
    return with_checked_hours(
        [_without_listed_closing_days(record, by_key.get(record.external_key)) for record in records], by_key
    )


def sports_hours(city_slug: str, kind: str = "") -> dict[str, CheckedHours]:
    checked = parse_sports_hours(DATA_FILE.read_bytes()).get(city_slug, {})
    return {key: facts for key, facts in checked.items() if key.startswith(kind)}
