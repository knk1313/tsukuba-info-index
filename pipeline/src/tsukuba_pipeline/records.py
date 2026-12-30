from datetime import date, time
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator, model_validator

AmenityValue = Literal["yes", "no", "unknown"]
PlaceKind = Literal["facility", "spot", "workspace"]
BloomStage = Literal["bud", "opening", "peak", "falling", "over"]
AMENITIES = (
    "wifi",
    "power",
    "parking",
    "food_allowed",
    "private_room",
    "meeting_room",
    "free_entry",
    "playground",
    "sandbox",
)

REGION_LATITUDE = (35.5, 36.6)
REGION_LONGITUDE = (139.6, 140.6)


class Occurrence(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    starts_on: date
    ends_on: date
    start_time: time | None = None
    end_time: time | None = None

    @model_validator(mode="after")
    def _ordered(self) -> "Occurrence":
        if self.ends_on < self.starts_on:
            raise ValueError("ends_on must not be before starts_on")
        return self


class _Common(BaseModel):
    model_config = ConfigDict(extra="forbid")

    external_key: str = Field(min_length=1)
    source_url: str = Field(min_length=1)
    name: str = Field(min_length=1)
    city_slug: str | None = None
    category_slug: str | None = None
    summary: str | None = None
    address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    is_free: bool | None = None
    fee_text: str | None = None
    official_url: str | None = None
    evidence: dict[str, str] = Field(default_factory=dict)
    flags: list[str] = Field(default_factory=list)

    @field_validator("name", "summary", "address", "fee_text", "official_url", mode="before")
    @classmethod
    def _blank_is_none(cls, value: object) -> object:
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value

    @model_validator(mode="after")
    def _location_in_region(self) -> "_Common":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("latitude and longitude must be given together")
        if self.latitude is not None and self.longitude is not None:
            if not (REGION_LATITUDE[0] <= self.latitude <= REGION_LATITUDE[1]) or not (
                REGION_LONGITUDE[0] <= self.longitude <= REGION_LONGITUDE[1]
            ):
                raise ValueError("location is outside the target region")
        return self


class PlaceRecord(_Common):
    kind: PlaceKind
    hours_text: str | None = None
    closed_days_text: str | None = None
    reservation_text: str | None = None
    conditions_text: str | None = None
    access_text: str | None = None
    amenities: dict[str, AmenityValue] = Field(default_factory=dict)
    verified_at: AwareDatetime | None = None

    @field_validator("amenities")
    @classmethod
    def _known_amenities(cls, value: dict[str, AmenityValue]) -> dict[str, AmenityValue]:
        unknown = set(value) - set(AMENITIES)
        if unknown:
            raise ValueError(f"unknown amenities: {sorted(unknown)}")
        return value

    def missing_required(self) -> list[str]:
        return [field for field in ("city_slug", "address") if getattr(self, field) is None]


class EventRecord(_Common):
    kind: Literal["event"] = "event"
    occurrences: list[Occurrence] = Field(default_factory=list)
    event_status: Literal["scheduled", "cancelled", "postponed", "unknown"] = "unknown"
    venue_name: str | None = None
    audiences: list[str] = Field(default_factory=list)
    organizer_name: str | None = None
    application_url: str | None = None
    source_city_slug: str | None = Field(default=None, exclude=True)
    verified_at: AwareDatetime | None = None

    @field_validator("occurrences")
    @classmethod
    def _one_per_start_in_order(cls, value: list[Occurrence]) -> list[Occurrence]:
        starts = {(o.starts_on, o.ends_on, o.start_time or time.max): o for o in reversed(value)}
        return [starts[key] for key in sorted(starts)]

    def missing_required(self) -> list[str]:
        missing = [field for field in ("city_slug",) if getattr(self, field) is None]
        if not self.occurrences:
            missing.append("occurrences")
        return missing


Record = PlaceRecord | EventRecord


class BloomRecord(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    guide: str = Field(min_length=1)
    spot: str = Field(min_length=1)
    variety: str | None = Field(default=None, min_length=1)
    observed_on: date
    stage: BloomStage
    words: str = Field(min_length=1)
    source_url: str = Field(min_length=1)

    @property
    def external_key(self) -> str:
        return "/".join((self.guide, self.spot, self.variety or "", self.observed_on.isoformat()))
