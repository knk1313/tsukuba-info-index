import csv
import math
import re
import unicodedata
from collections import defaultdict
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass

Point = tuple[float, float]

COLUMNS = (
    "市区町村名",
    "大字・丁目名",
    "街区符号・地番",
    "緯度",
    "経度",
    "更新前履歴フラグ",
    "更新後履歴フラグ",
)
REMOVED = "3"
MAX_SPREAD_METERS = 500
MAX_LOTS_PER_POINT = 3
KANJI = "〇一二三四五六七八九"
CITY = re.compile(
    r"^(?:茨城県)?(?:[^市町村]{1,6}郡)?(つくば市|守谷市|土浦市|牛久市|つくばみらい市|常総市|下妻市|取手市|龍ケ崎市|阿見町)"
)


def _plain(text: str) -> str:
    plain = re.sub(r"\s", "", unicodedata.normalize("NFKC", text)).replace("ヶ", "ケ")
    return re.sub(r"(?<=\d)[‐‑–—−ー](?=\d)", "-", plain)


def _kanji(number: int) -> str:
    tens, ones = divmod(number, 10)
    head = "" if tens == 0 else "十" if tens == 1 else f"{KANJI[tens]}十"
    return head + (KANJI[ones] if ones else "")


def _town(text: str) -> str:
    return _plain(text).removeprefix("大字")


def _meters(a: Point, b: Point) -> float:
    north = (a[0] - b[0]) * 111_000
    east = (a[1] - b[1]) * 111_000 * math.cos(math.radians(a[0]))
    return math.hypot(north, east)


def _middle(points: Sequence[Point]) -> Point | None:
    if any(_meters(a, b) > MAX_SPREAD_METERS for a in points for b in points):
        return None
    return sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points)


def _is_coarse(points: Sequence[Point], lots: Iterable[Sequence[Point]]) -> bool:
    return sum(1 for other in lots if set(other) & set(points)) > MAX_LOTS_PER_POINT


def _town_and_lot(rest: str, towns: Iterable[str]) -> tuple[str, str] | None:
    chome = re.match(r"(\D+?)(\d{1,2})(?:丁目|-)(\d+)(?!\d)", rest)
    if chome and 0 < int(chome[2]):
        town = f"{chome[1]}{_kanji(int(chome[2]))}丁目"
        if town in towns:
            return town, chome[3]
    plain = re.match(r"(\D+)(\d+)(?!\d|丁目)", rest)
    return (plain[1], plain[2]) if plain and plain[1] in towns else None


@dataclass(frozen=True)
class AddressPoints:
    lots: Mapping[str, Mapping[str, Mapping[str, Sequence[Point]]]]

    def covers(self, address: str | None) -> bool:
        city = CITY.match(_plain(address or ""))
        return bool(city) and city[1] in self.lots

    def locate(self, address: str | None) -> Point | None:
        text = _plain(address or "")
        city = CITY.match(text)
        if not city:
            return None
        towns = self.lots.get(city[1], {})
        found = _town_and_lot(_town(text[city.end() :]), towns)
        if not found:
            return None
        lots = towns[found[0]]
        points = lots.get(found[1])
        if not points or (not found[0].endswith("丁目") and _is_coarse(points, lots.values())):
            return None
        return _middle(points)


def load_address_points(lines: Iterable[str]) -> AddressPoints:
    reader = csv.DictReader(lines)
    missing = [name for name in COLUMNS if name not in (reader.fieldnames or [])]
    if missing:
        raise ValueError(f"街区レベル位置参照情報の列が見つからない: {'、'.join(missing)}")
    lots: dict[str, dict[str, dict[str, list[Point]]]] = defaultdict(lambda: defaultdict(lambda: defaultdict(list)))
    for row in reader:
        city = CITY.match(_plain(row["市区町村名"]))
        if not city or REMOVED in (row["更新前履歴フラグ"], row["更新後履歴フラグ"]):
            continue
        point = (float(row["緯度"]), float(row["経度"]))
        lots[city[1]][_town(row["大字・丁目名"])][_plain(row["街区符号・地番"])].append(point)
    if not lots:
        raise ValueError("街区レベル位置参照情報に、対象の市町村の行がない")
    return AddressPoints(lots)
