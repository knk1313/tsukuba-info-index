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

_NOT_THE_SITE = r"(?!場|駅|から|・?[^\s、。()]*(?:主催|共催))"
_COVERED = {slug: re.compile(name + _NOT_THE_SITE) for slug, name in CITIES.items()}
_OUTSIDE = re.compile(rf"(?:{OUTSIDE_CITIES}){_NOT_THE_SITE}|(?:^|(?<=[県郡]))(?:{OUTSIDE_TOWNS})")


def _plain(text: str) -> str:
    text = re.sub(r"\s", "", unicodedata.normalize("NFKC", text))
    return re.sub("[龍竜][ケヶガが]崎", "龍ケ崎", text)


def held_in(source_city: str, *texts: str | None) -> tuple[str, list[str]]:
    written = [_plain(text) for text in texts if text]
    covered = {slug for slug, name in _COVERED.items() if any(name.search(text) for text in written)}
    outside = sorted({name for text in written for name in _OUTSIDE.findall(text)})
    city = covered.pop() if len(covered) == 1 and not outside else source_city
    return city, [f"outside_covered_cities:{name}" for name in outside]
