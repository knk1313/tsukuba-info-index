import json
import logging
import re
import unicodedata
from collections import defaultdict
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urlsplit

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from tsukuba_pipeline.records import PlaceRecord

log = logging.getLogger(__name__)

DATA_FILE = Path(__file__).with_name("official_pages.json")
HOSTS = {
    "tsukuba-parks": "www.city.tsukuba.lg.jp",
    "moriya-parks": "www.city.moriya.ibaraki.jp",
    "moriya-facilities": "www.city.moriya.ibaraki.jp",
}


def _plain(text: str) -> str:
    return "".join(unicodedata.normalize("NFKC", text).split())


class OfficialPage(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    key: str = Field(min_length=1)
    official_url: str
    page_title: str = Field(min_length=1)
    checked_at: AwareDatetime

    @model_validator(mode="after")
    def _about_this_place(self) -> "OfficialPage":
        name, title = _plain(self.key.split(":", 1)[-1]), _plain(self.page_title)
        if name not in title and title not in name:
            raise ValueError(f"ページの題名が施設の名前と合わない: {self.key}")
        if self.checked_at > datetime.now(UTC):
            raise ValueError(f"checked_atが未来の日時になっている: {self.key}")
        return self


def _one_place_page(url: str, host: str) -> bool:
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.netloc == host and bool(re.search(r"/\d+\.html$", parts.path))


def parse_official_pages(body: bytes) -> dict[str, dict[str, OfficialPage]]:
    sources: dict[str, dict[str, OfficialPage]] = {}
    for source, entries in json.loads(body).items():
        if source not in HOSTS:
            raise ValueError(f"公式ページの一覧を使わない情報源: {source}")
        pages = [OfficialPage.model_validate(entry) for entry in entries]
        wrong = [page.key for page in pages if not _one_place_page(page.official_url, HOSTS[source])]
        if wrong:
            raise ValueError(f"市の、1つの施設についてのページではない: {wrong}")
        sources[source] = {_plain(page.key): page for page in pages}
        if len(sources[source]) != len(pages) or len({page.official_url for page in pages}) != len(pages):
            raise ValueError(f"同じkeyか同じページが2回ある: {source}")
    return sources


def official_pages(source: str, kind: str = "") -> dict[str, OfficialPage]:
    listed = parse_official_pages(DATA_FILE.read_bytes())[source]
    return {key: page for key, page in listed.items() if key.startswith(kind)}


def with_official_pages(records: Sequence[PlaceRecord], pages: Mapping[str, OfficialPage]) -> list[PlaceRecord]:
    found: dict[str, list[int]] = defaultdict(list)
    for index, record in enumerate(records):
        for key in {_plain(record.name), _plain(record.external_key)}:
            if key in pages:
                found[key].append(index)
    unmatched = [page.key for key, page in pages.items() if len(found[key]) != 1]
    if unmatched:
        log.warning("official_pages.jsonの場所が一覧に1つだけ見つからず、リンクを付けない: %s", "、".join(unmatched))
    linked = {matches[0]: pages[key] for key, matches in found.items() if len(matches) == 1}
    return [_linked(record, linked.get(index)) for index, record in enumerate(records)]


def _linked(record: PlaceRecord, page: OfficialPage | None) -> PlaceRecord:
    if page is None or record.official_url:
        return record
    evidence = {**record.evidence, "official_url": page.page_title}
    return record.model_copy(update={"official_url": page.official_url, "evidence": evidence})
