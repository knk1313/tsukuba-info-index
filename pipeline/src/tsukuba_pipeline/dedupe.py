import re
import unicodedata

from tsukuba_pipeline.municipalities import CITIES

SIMILARITY_THRESHOLD = 0.6
PLACE_DISTANCE_METERS = 200
CONTAINED_MIN_LENGTH = 4
CONTAINED_SCORE = 0.8


def normalize_name(name: str) -> str:
    text = unicodedata.normalize("NFKC", name)
    return re.sub(r"[\s・、。,.]", "", text).lower()


def _trigrams(text: str) -> set[str]:
    padded = f"  {text} "
    return {padded[i : i + 3] for i in range(len(padded) - 2)}


def name_similarity(a: str, b: str) -> float:
    left, right = normalize_name(a), normalize_name(b)
    if not left or not right:
        return 0.0
    if left == right:
        return 1.0
    shorter, longer = sorted((left, right), key=len)
    if len(shorter) >= CONTAINED_MIN_LENGTH and shorter in longer:
        return CONTAINED_SCORE
    x, y = _trigrams(left), _trigrams(right)
    return len(x & y) / len(x | y)


def is_duplicate_candidate(a: str, b: str) -> bool:
    return name_similarity(a, b) >= SIMILARITY_THRESHOLD


KANJI_DIGITS = {"〇": 0, "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9}


def _kanji_number(text: str) -> str:
    if "十" not in text:
        return "".join(str(KANJI_DIGITS[c]) for c in text)
    tens, _, ones = text.partition("十")
    return str((KANJI_DIGITS[tens] if tens else 1) * 10 + (KANJI_DIGITS[ones] if ones else 0))


def normalize_address(address: str) -> str:
    text = re.sub(r"\s", "", unicodedata.normalize("NFKC", address))
    text = re.sub(r"^茨城県", "", text)
    text = re.sub(r"^[^市町村]*?郡", "", text)
    text = text.replace("大字", "")
    text = re.sub(r"[〇一二三四五六七八九十]+", lambda m: _kanji_number(m.group()), text)
    text = re.sub(r"(\d)(丁目|番地の|番地|番|号)", r"\1-", text)
    text = re.sub(r"(\d)の(\d)", r"\1-\2", text)
    text = re.sub(r"[‐－ー―−]", "-", text)
    return re.sub(r"-+", "-", text).strip("-")


BRACKETED_DATE = re.compile(r"【[^】]*\d+月\d+日[^】]*】")
CALLED_OFF_MARK = re.compile(r"[【(\[][^】)\]]*(?:中止|延期)[^】)\]]*[】)\]]")
YEAR = re.compile(r"令和\d+年度?|20\d{2}(?:年度?)?")
EDITION = re.compile(r"第\d+回")
PUNCTUATION = re.compile(r"[^\w]|[ー―–—]")
DISTINCT_NAME_LENGTH = 6
VENUE_PARTS = re.compile(r"[、（）()「」]")


def _event_key(name: str) -> str:
    text = EDITION.sub("", YEAR.sub("", CALLED_OFF_MARK.sub("", BRACKETED_DATE.sub("", normalize_name(name))))).replace(
        "ヶ", "ケ"
    )
    for city in CITIES.values():
        text = text.removeprefix(city)
    return PUNCTUATION.sub("", text)


def _share_a_venue(a: str, b: str) -> bool:
    left, right = ([part for part in VENUE_PARTS.split(text) if part.strip()] for text in (a, b))
    pairs = [(left[:1], right), (right[:1], left)]
    return any(is_duplicate_candidate(main, part) for mains, parts in pairs for main in mains for part in parts)


def is_same_event(
    name: str, other_name: str, venue: str | None, other_venue: str | None, same_page: bool = False
) -> bool:
    key = _event_key(name)
    if not key or key != _event_key(other_name):
        return False
    editions = [set(EDITION.findall(normalize_name(text))) for text in (name, other_name)]
    if all(editions) and editions[0] != editions[1]:
        return False
    if venue and other_venue:
        return is_duplicate_candidate(venue, other_venue) or (same_page and _share_a_venue(venue, other_venue))
    return len(key) >= DISTINCT_NAME_LENGTH


HALL_ROOMS = {
    "ノバホール大ホール",
    "ノバホール小ホール",
    "つくばカピオホール",
    "つくばカピオアリーナ",
    "市民ホールつくばね",
}


def is_same_room(venue: str | None, other_venue: str | None) -> bool:
    rooms = {normalize_name(name or "") for name in (venue, other_venue)}
    return len(rooms) == 1 and rooms <= {normalize_name(room) for room in HALL_ROOMS}


PART_SUFFIX = re.compile(
    r"^(?:(?:野球場|球場|町民球場|テニスコート|テニス練習場|陸上競技場|競技場|プール|体育館|武道館|弓道場|管理棟|"
    r"グラウンド|グランド|運動場|多目的広場|広場|駐車場|相撲場|ゲートボール場|ソフトボール場|サッカー場)・?)+$"
)


def is_part_of(a: str, b: str) -> bool:
    left, right = normalize_name(a), normalize_name(b)
    shorter, longer = sorted((left, right), key=len)
    if shorter == longer or not longer.startswith(shorter):
        return False
    rest = re.sub(r"[()（）\[\]［］]", "", longer[len(shorter) :])
    return bool(PART_SUFFIX.match(rest))


def place_duplicate(a: str, b: str, distance: float | None, addresses: tuple[str | None, str | None]) -> bool:
    if is_part_of(a, b) or name_similarity(a, b) < SIMILARITY_THRESHOLD:
        return False
    if distance is not None:
        return distance <= PLACE_DISTANCE_METERS
    first, second = addresses
    if not first or not second:
        return False
    return normalize_address(first) == normalize_address(second)


VENUE_MIN_LENGTH = 4
LISTED_VENUES = re.compile(r"、(?![^（(]*[）)])")
VENUE_NICKNAMES = {
    "中央公民館": "もりりん中央",
    "郷州公民館": "もりりん郷州",
    "高野公民館": "もりりん高野",
    "北守谷公民館": "もりりん北守谷",
    "もりりん中央(中央公民館)": "中央公民館",
    "もりりん郷州(郷州公民館)": "郷州公民館",
    "もりりん高野(高野公民館)": "高野公民館",
    "もりりん北守谷(北守谷公民館)": "北守谷公民館",
    "守谷市民交流館(モリヤガーレ)": "モリヤガーレ",
    "エスカード生涯学習センター": "エスカードホール",
    "ニューライフアリーナ龍ケ崎(たつのこアリーナ)": "たつのこアリーナ",
    "tokiwaスタジアム龍ケ崎(たつのこスタジアム)": "たつのこスタジアム",
    "大昭ホール龍ケ崎(龍ケ崎市文化会館)": "龍ケ崎市文化会館",
    "lixil下妻総合体育館": "下妻総合体育館",
    "下妻市にぎわい広場粉クリドームしもつま": "粉クリドームしもつま",
    "jspi取手グリーンスポーツセンター(取手グリーンスポーツセンター)": "取手グリーンスポーツセンター",
    "fuyouアリーナ藤代(藤代スポーツセンター)": "藤代スポーツセンター",
    "常陽建設ふじしろ図書館(ふじしろ図書館)": "ふじしろ図書館",
    "ニチガス取手ウェルネスプラザ": "取手ウェルネスプラザ",
    "j:comスタジアム土浦(川口運動公園野球場)": "川口運動公園",
    "j:comフィールド土浦(川口運動公園陸上競技場)": "川口運動公園",
    "雅電設ファミリー球場新治(新治運動公園野球場)": "新治運動公園",
    "つくば電気通信新治グラウンド(新治運動公園多目的グラウンド)": "新治運動公園",
    "田中冷設神立野球場(神立公園野球場)": "神立公園野球場",
    "h-nacヒューナックアクアパーク水郷(水郷プール)": "水郷プール",
    "クラフトシビックホール土浦(土浦市民会館)": "市民会館",
    "lixil石下総合体育館": "石下総合体育館",
    "まつうらわくわくパークあみ(あみ子育て支援センター)": "あみ子育て支援センター",
}


def _without_municipality(key: str) -> tuple[str, str] | None:
    for municipality in CITIES.values():
        if key.startswith(municipality):
            rest = key[len(municipality) :]
            if rest.startswith(("役所", "役場", "民")):
                rest = municipality[-1] + rest
            return municipality, rest.removeprefix("立")
    return None


def _matched_length(venue: str, name: str) -> int:
    text, key = normalize_name(venue), normalize_name(name)
    anywhere = (key, re.sub(r"\([^()]*\)$", "", key), VENUE_NICKNAMES.get(key, ""))
    lengths = [len(alias) for alias in anywhere if len(alias) >= VENUE_MIN_LENGTH and alias in text]
    if municipal := _without_municipality(key):
        municipality, short = municipal
        if len(short) >= VENUE_MIN_LENGTH and text.startswith((short, municipality + short)):
            lengths.append(len(short))
    return max(lengths, default=0)


def names_several_venues(venue: str | None) -> bool:
    if not venue:
        return False
    text = re.sub(r"\s", "", unicodedata.normalize("NFKC", venue))
    return ("①" in venue and "②" in venue) or ("(1)" in text and "(2)" in text)


def match_venue(venue: str | None, places: list[tuple[str, str]]) -> str | None:
    if not venue or names_several_venues(venue):
        return None
    listed = {_longest_match(part, places) for part in LISTED_VENUES.split(venue)} - {None}
    return None if len(listed) > 1 else _longest_match(venue, places)


def _longest_match(venue: str, places: list[tuple[str, str]]) -> str | None:
    hits: dict[str, int] = {}
    for place_id, name in places:
        if length := _matched_length(venue, name):
            hits[place_id] = max(hits.get(place_id, 0), length)
    if not hits:
        return None
    best = max(hits.values())
    winners = [place_id for place_id, length in hits.items() if length == best]
    return winners[0] if len(winners) == 1 else None
