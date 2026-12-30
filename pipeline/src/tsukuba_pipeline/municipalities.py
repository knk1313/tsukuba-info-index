import re
import unicodedata

CITIES = {
    "tsukuba": "つくば市",
    "tsuchiura": "土浦市",
    "ushiku": "牛久市",
    "tsukubamirai": "つくばみらい市",
    "moriya": "守谷市",
    "joso": "常総市",
    "shimotsuma": "下妻市",
    "ami": "阿見町",
    "toride": "取手市",
    "ryugasaki": "龍ケ崎市",
}
OUTSIDE_CITIES = (
    "水戸市|日立市|古河市|石岡市|結城市|常陸太田市|高萩市|北茨城市|笠間市|ひたちなか市|鹿嶋市|潮来市|常陸大宮市|"
    "那珂市|筑西市|坂東市|稲敷市|かすみがうら市|桜川市|神栖市|行方市|鉾田市|小美玉市"
)
OUTSIDE_TOWNS = "茨城町|大洗町|城里町|東海村|大子町|美浦村|河内町|八千代町|五霞町|境町|利根町"
CHECKED_VENUES = {"霞ケ浦文化体育会館": "tsuchiura"}

_NOT_THE_SITE = "(?!場|駅|から|産(?!業))"
_BUILDING = "[館所場園校庁役室院寺階棟店]|センター|ホール|プラザ|スタジアム|コート|グラウンド|ビル|神社|教会"
_NAMES_A_PLACE = rf"(?=[\s(),、・」]|$|[^\s()]*(?:\d|{_BUILDING}))"
_ADDRESS = {slug: re.compile(name + _NOT_THE_SITE) for slug, name in CITIES.items()}
_VENUE = {slug: re.compile(name + _NOT_THE_SITE + _NAMES_A_PLACE) for slug, name in CITIES.items()}
_OUTSIDE = re.compile(rf"(?:{OUTSIDE_CITIES}){_NOT_THE_SITE}|(?:^|(?<=[県郡]))(?:{OUTSIDE_TOWNS})")
NOT_THE_VENUE = "主催|共催|後援|協力|協賛|講師|出店|受付|問い?合|申し?込|事務局|雨天|荒天"
_OTHERS_IN_BRACKETS = re.compile(rf"\([^()]*(?:{NOT_THE_VENUE})[^()]*\)")


def _place(text: str | None) -> str:
    text = re.sub("[龍竜][ケヶガが]崎", "龍ケ崎", unicodedata.normalize("NFKC", text or ""))
    text = re.sub("霞[ケヶガが]浦", "霞ケ浦", text)
    text = _OTHERS_IN_BRACKETS.sub(" ", text)
    return "" if re.search(NOT_THE_VENUE, text) else text


def held_in(source_city: str, address: str | None, venue: str | None) -> tuple[str, list[str]]:
    address, venue = _place(address), _place(venue)
    covered = {slug for slug in CITIES if _ADDRESS[slug].search(address) or _VENUE[slug].search(venue)}
    covered |= {slug for name, slug in CHECKED_VENUES.items() if name in venue}
    outside = sorted({name for text in (address, venue) for name in _OUTSIDE.findall(re.sub(r"\s", "", text))})
    city = covered.pop() if len(covered) == 1 and not outside else source_city
    return city, [f"outside_covered_cities:{name}" for name in outside]
