import csv
import io
import re
from collections import Counter
from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from tsukuba_pipeline.records import PlaceRecord

EXCLUDED_WORDS = (
    "学校",
    "保育",
    "幼稚園",
    "こども園",
    "役場",
    "役所",
    "庁舎",
    "出張所",
    "消防",
    "浄水",
    "清掃",
    "処理",
    "墓",
    "斎場",
    "住宅",
    "駐車場",
    "駐輪場",
    "トイレ",
    "児童クラブ",
    "給食",
    "防災倉庫",
    "ポンプ場",
)

CATEGORY_WORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("library", ("図書館", "図書室")),
    ("sports", ("体育館", "武道館", "プール", "運動場", "野球場", "テニス", "運動公園", "スポーツ")),
    (
        "culture",
        ("文化センター", "市民会館", "文化会館", "ホール", "博物館", "資料館", "美術館", "記念館", "郷土館"),
    ),
    ("study-space", ("学習センター", "学習館", "生涯学習")),
    (
        "community-center",
        ("公民館", "交流センター", "コミュニティセンター", "ふれあいセンター", "市民センター", "地区センター"),
    ),
)

WEEKDAY_CHARS = set("月火水木金土日祝")

ALIASES: Mapping[str, tuple[str, ...]] = {
    "id": ("ID", "NO"),
    "name": ("名称",),
    "address": ("所在地_連結表記", "住所"),
    "city_name": ("所在地_市区町村", "市区町村名", "地方公共団体名"),
    "latitude": ("緯度",),
    "longitude": ("経度",),
    "weekdays": ("利用可能曜日",),
    "opens": ("開始時間",),
    "closes": ("終了時間",),
    "hours_note": ("利用可能時間特記事項", "利用可能日時特記事項"),
    "description": ("説明",),
    "url": ("URL",),
    "food": ("飲食可否",),
}


@dataclass(frozen=True)
class StandardFacilityOptions:
    city_slug: str
    city_name: str
    prefecture_city_prefix: str
    dataset_url: str
    encoding_candidates: tuple[str, ...] = ("utf-8-sig", "cp932")


def classify_facility(name: str) -> str | None:
    if any(word in name for word in EXCLUDED_WORDS):
        return None
    for slug, words in CATEGORY_WORDS:
        if any(word in name for word in words):
            return slug
    return None


def decode_csv(body: bytes, encodings: Sequence[str]) -> list[dict[str, str]]:
    last_error: UnicodeDecodeError | None = None
    for encoding in encodings:
        try:
            text = body.decode(encoding)
        except UnicodeDecodeError as error:
            last_error = error
            continue
        return [dict(row) for row in csv.DictReader(io.StringIO(text))]
    raise ValueError(f"cannot decode CSV with {list(encodings)}") from last_error


def _pick(row: Mapping[str, str], key: str) -> str | None:
    for column in ALIASES[key]:
        value = row.get(column)
        if value is not None and value.strip():
            return value.strip()
    return None


def _coordinate(value: str | None) -> float | None:
    if value is None:
        return None
    try:
        return float(value)
    except ValueError:
        return None


def _location(row: Mapping[str, str]) -> tuple[float | None, float | None]:
    latitude = _coordinate(_pick(row, "latitude"))
    longitude = _coordinate(_pick(row, "longitude"))
    if latitude is None or longitude is None:
        return None, None
    if not (35.5 <= latitude <= 36.6 and 139.6 <= longitude <= 140.6):
        return None, None
    return latitude, longitude


def _hours_text(row: Mapping[str, str]) -> str | None:
    opens, closes = _pick(row, "opens"), _pick(row, "closes")
    weekdays = _pick(row, "weekdays")
    note = _pick(row, "hours_note")
    parts: list[str] = []
    if opens and closes:
        span = f"{opens}〜{closes}"
        if weekdays and set(weekdays) <= WEEKDAY_CHARS:
            span += f"（{weekdays}）"
        parts.append(span)
    if note:
        parts.append(note)
    return "。".join(parts) or None


def _address(row: Mapping[str, str], options: StandardFacilityOptions) -> str | None:
    address = _pick(row, "address")
    if address is None:
        return None
    if address.startswith(("茨城県", options.city_name)):
        return address
    return options.prefecture_city_prefix + address


def _food(row: Mapping[str, str]) -> str | None:
    value = _pick(row, "food")
    if value in ("可", "有"):
        return "yes"
    if value in ("否", "不可", "無"):
        return "no"
    return None


def parse_standard_facilities(body: bytes, options: StandardFacilityOptions) -> list[PlaceRecord]:
    rows = decode_csv(body, options.encoding_candidates)
    key_counts = Counter(_pick(row, "id") for row in rows)
    records: list[PlaceRecord] = []
    for row in rows:
        name = _pick(row, "name")
        key = _pick(row, "id")
        if not name:
            continue
        if not key or key_counts[key] > 1:
            key = f"name:{name}"
        category = classify_facility(name)
        if category is None:
            continue
        latitude, longitude = _location(row)
        amenities = {}
        food = _food(row)
        if food:
            amenities["food_allowed"] = food
        url = _pick(row, "url")
        records.append(
            PlaceRecord(
                kind="facility",
                external_key=key,
                source_url=url or options.dataset_url,
                name=name,
                city_slug=options.city_slug,
                category_slug=category,
                summary=_pick(row, "description"),
                address=_address(row, options),
                latitude=latitude,
                longitude=longitude,
                hours_text=_hours_text(row),
                official_url=url if url and re.match(r"^https?://", url) else None,
                amenities=amenities,
            )
        )
    return records
