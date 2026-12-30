import json
import re
import unicodedata
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from tsukuba_pipeline.records import PlaceRecord

DATA_FILE = Path(__file__).with_name("park_positions.json")
MAP_CENTER = re.compile(r"^https://maps\.gsi\.go\.jp/#(1[78])/(\d+\.\d+)/(\d+\.\d+)/")
CITY_OF_SOURCE = {
    "tsukuba-parks": ("www.city.tsukuba.lg.jp", (35.96, 36.24), (139.99, 140.18)),
    "tsukuba-facilities": ("www.city.tsukuba.lg.jp", (35.96, 36.24), (139.99, 140.18)),
    "moriya-parks": ("www.city.moriya.ibaraki.jp", (35.89, 35.99), (139.93, 140.05)),
}


def _plain(text: str) -> str:
    return "".join(unicodedata.normalize("NFKC", text).split())


class ParkPosition(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    name: str = Field(min_length=1)
    latitude: float
    longitude: float
    checked_at: AwareDatetime
    official_url: str = Field(pattern=r"^https://")
    official_words: str = Field(min_length=1)
    map_url: str
    map_match: str = Field(min_length=1)

    @model_validator(mode="after")
    def _traceable(self) -> "ParkPosition":
        center = MAP_CENTER.match(self.map_url)
        if not center or (float(center[2]), float(center[3])) != (self.latitude, self.longitude):
            raise ValueError(f"位置が、国土地理院の地図（ズーム17か18）の中心と合わない: {self.name}")
        if self.checked_at > datetime.now(UTC):
            raise ValueError(f"checked_atが未来の日時になっている: {self.name}")
        return self

    @property
    def evidence(self) -> str:
        return f"{self.official_words}（ {self.official_url} ）／{self.map_match}（ {self.map_url} ）"


def _in_city(position: ParkPosition, source: str) -> bool:
    host, (south, north), (west, east) = CITY_OF_SOURCE[source]
    return (
        urlsplit(position.official_url).netloc == host
        and south <= position.latitude <= north
        and west <= position.longitude <= east
    )


def parse_park_positions(body: bytes) -> dict[str, list[ParkPosition]]:
    sources: dict[str, list[ParkPosition]] = {}
    for source, entries in json.loads(body).items():
        if source not in CITY_OF_SOURCE:
            raise ValueError(f"公園の位置の表を使わない情報源: {source}")
        positions = [ParkPosition.model_validate(entry) for entry in entries]
        outside = [position.name for position in positions if not _in_city(position, source)]
        if outside:
            raise ValueError(f"位置か公式ページが、その市のものではない: {outside}")
        if len({_plain(position.name) for position in positions}) != len(positions):
            raise ValueError(f"同じ名前の公園がある: {source}")
        sources[source] = positions
    return sources


def park_positions(source: str) -> list[ParkPosition]:
    return parse_park_positions(DATA_FILE.read_bytes())[source]


def _placed(record: PlaceRecord, position: ParkPosition | None) -> PlaceRecord:
    if position is None or record.latitude is not None:
        return record
    return record.model_copy(
        update={
            "latitude": position.latitude,
            "longitude": position.longitude,
            "evidence": {**record.evidence, "latitude": position.evidence},
        }
    )


def with_positions(
    records: Sequence[PlaceRecord],
    positions: Sequence[ParkPosition],
    by: Literal["name", "external_key"] = "name",
) -> list[PlaceRecord]:
    names = [_plain(getattr(record, by)) for record in records]
    unmatched = [position.name for position in positions if names.count(_plain(position.name)) != 1]
    if unmatched:
        raise LookupError(f"park_positions.jsonの場所が一覧にないか、同じ名前が2つある: {unmatched}")
    by_name = {_plain(position.name): position for position in positions}
    return [_placed(record, by_name.get(name)) for record, name in zip(records, names, strict=True)]
