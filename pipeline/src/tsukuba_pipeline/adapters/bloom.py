import json
import re
import unicodedata
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass, replace
from datetime import date, timedelta
from typing import TypedDict
from urllib.parse import urljoin, urlsplit

from bs4 import BeautifulSoup, Tag

from tsukuba_pipeline.adapters.base import BloomReports, ExtractContext, PermanentExtractError, SourceSpec
from tsukuba_pipeline.adapters.event_pages import readable, text_lines
from tsukuba_pipeline.adapters.events import SITE_FACTS_LICENSE, japan_today
from tsukuba_pipeline.bloom_state import state_in_cell, state_of, states_by_kind
from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.records import BloomRecord

FIRST_MONTH, LAST_MONTH = 1, 5
LONGEST_FROM_PHOTO_TO_UPDATE = timedelta(days=31)

_REIWA = re.compile(r"令和(\d+|元)年")
_MONTH_DAY = re.compile(r"(\d{1,2})月(\d{1,2})日")
_FULL_DATE = re.compile(r"(\d{4})年(\d{1,2})月(\d{1,2})日")
_NOT_A_DAY_OF_ITS_OWN = r"(?! ?(?:から|まで|に|は|の|より|頃|ごろ|[~〜・、,(-]))"
_DATED_LINE = re.compile(
    r"(?:令和(?P<reiwa>\d+)年|(?P<year>\d{4})年)?(?P<month>\d{1,2})月 ?(?P<day>\d{1,2}) ?日"
    r"(?:\([月火水木金土日](?:曜日?)?(?:・祝)?\))?(?:現在|更新|撮影)?:?" + _NOT_A_DAY_OF_ITS_OWN + " ?(?P<text>.*)"
)
_LOOKS_DATED = re.compile(
    r"(?:(?:令和\d+年|\d{4}年)?\d{1,2}月 ?\d{1,2} ?日(?!から|まで|に|は|の|より|[~〜-])|\d{1,2}[/.]\d{1,2}(?!\d))"
    "|.*(?:昨年|去年|前年|過去)"
)
_SHIMOTSUMA_PHOTO = re.compile(r"(\d{4})年(\d{1,2})月(\d{1,2})日撮影@(?:砂沼)?(南岸遊歩道|観桜苑)(?:周辺)?\s*【(.+?)】")


class Entry(TypedDict):
    on: str
    spot: str
    text: str


Reader = Callable[[bytes], list[Entry]]


def _plain(text: str) -> str:
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", text)).strip()


def _text(part: Tag | None) -> str:
    return _plain(" ".join(text_lines([part]))) if part else ""


def _day(year: int, month: str, day: str) -> date | None:
    try:
        return date(year, int(month), int(day))
    except ValueError:
        return None


def _reiwa_year(text: str) -> int | None:
    found = _REIWA.search(re.sub(r"\s", "", _plain(text)))
    return 2018 + (1 if found[1] == "元" else int(found[1])) if found else None


def _written_day(line: re.Match[str], year_of_the_page: int | None) -> date | None:
    year = 2018 + int(line["reiwa"]) if line["reiwa"] else int(line["year"] or year_of_the_page or 0)
    return _day(year, line["month"], line["day"])


def _entry(on: date | None, spot: str, text: str) -> list[Entry]:
    return [Entry(on=on.isoformat(), spot=spot, text=text)] if on and text else []


def _links(html: bytes, base: str, title: re.Pattern[str]) -> list[tuple[str, str]]:
    found = [(_text(a), urljoin(base, str(a["href"]))) for a in readable(html).find_all("a", href=True)]
    return [(text, url) for text, url in found if title.search(text) and urlsplit(url).netloc == urlsplit(base).netloc]


def newest_by_year(html: bytes, base: str, title: re.Pattern[str]) -> str | None:
    dated = [(year, url) for text, url in _links(html, base, title) if (year := _reiwa_year(text))]
    return max(dated, key=lambda found: found[0])[1] if dated else None


def first_listed(html: bytes, base: str, title: re.Pattern[str]) -> str | None:
    return next((url for _, url in _links(html, base, title)), None)


RYUGASAKI_SPOTS = {
    "般若院": "hannyain",
    "龍ヶ岡公園": "ryugaoka-park",
    "森林公園": "forest-park",
    "ふるさとふれあい公園": "furusato-park",
    "ふれあい公園": "furusato-park",
}


def _photo_day(soup: BeautifulSoup) -> date | None:
    taken = _MONTH_DAY.search(_text(soup.find("h1")))
    update = re.search(r"更新日[:：]\s*" + _FULL_DATE.pattern, _plain(soup.get_text(" ")))
    updated = _day(int(update[1]), update[2], update[3]) if update else None
    if not taken or not updated:
        return None
    for year in (updated.year, updated.year - 1):
        day = _day(year, taken[1], taken[2])
        if day and timedelta(0) <= updated - day <= LONGEST_FROM_PHOTO_TO_UPDATE:
            return day
    return None


def read_ryugasaki(html: bytes) -> list[Entry]:
    soup = readable(html)
    day = _photo_day(soup)
    entries: list[Entry] = []
    for table in soup.find_all("table"):
        rows = [[_text(cell) for cell in row.find_all(["th", "td"])] for row in table.find_all("tr")]
        if not rows or rows[0] != ["場所", "開花状況"]:
            continue
        for row in rows[1:]:
            name = row[0].split("(")[0].strip()
            if len(row) == 2 and name in RYUGASAKI_SPOTS:
                entries += _entry(day, RYUGASAKI_SPOTS[name], row[1])
    return entries


def read_toride(html: bytes) -> list[Entry]:
    soup = readable(html)
    year = _reiwa_year(_text(soup.find("h1")))
    entries: list[Entry] = []
    for heading in soup.find_all("h2"):
        found = _DATED_LINE.fullmatch(_text(heading))
        if found:
            entries += _entry(_written_day(found, year), "toride-city-hall", found["text"])
    return entries


def read_shimotsuma(html: bytes) -> list[Entry]:
    spots = {"南岸遊歩道": "sanuma", "観桜苑": "kanoen"}
    flower = ""
    entries: list[Entry] = []
    for heading in readable(html).find_all(["h3", "h4"]):
        text = _text(heading)
        if heading.name == "h3":
            flower = text
            continue
        found = _SHIMOTSUMA_PHOTO.search(text)
        if found and flower.startswith("桜"):
            entries += _entry(_day(int(found[1]), found[2], found[3]), spots[found[4]], found[5])
    return entries


def read_kasumigaura(html: bytes) -> list[Entry]:
    soup = readable(html)
    year = _reiwa_year(_text(soup.find("h1")))
    article = soup.find("article") or soup
    dated: list[tuple[date | None, list[str]]] = [(None, [])]
    for line in (_plain(line) for line in text_lines([article])):
        found = _DATED_LINE.fullmatch(line)
        if found:
            dated.append((_written_day(found, year), [found["text"]]))
        elif _LOOKS_DATED.match(line):
            dated.append((None, []))
        else:
            dated[-1][1].append(line)
    return [entry for on, lines in dated for entry in _entry(on, "kasumigaura-park", "\n".join(filter(None, lines)))]


def _records(entry: Entry, url: str, split_by_kind: bool, cells: bool) -> Iterable[BloomRecord]:
    on = date.fromisoformat(entry["on"])
    if split_by_kind:
        for (guide, variety), state in states_by_kind(entry["text"]).items():
            yield BloomRecord(
                guide=guide, spot=entry["spot"], variety=variety, observed_on=on, source_url=url, **state._asdict()
            )
        return
    state = state_in_cell(entry["text"]) if cells else state_of(entry["text"])
    if state:
        yield BloomRecord(guide="sakura", spot=entry["spot"], observed_on=on, source_url=url, **state._asdict())


@dataclass(frozen=True)
class BloomAdapter:
    spec: SourceSpec
    read: Reader
    listed_as: Callable[[bytes], str | None] | None = None
    split_by_kind: bool = False
    cells: bool = False
    link: str | None = None
    today: Callable[[], date] = japan_today

    def fetch(self, fetcher: PoliteFetcher) -> Sequence[FetchResult]:
        if not FIRST_MONTH <= self.today().month <= LAST_MONTH:
            return []
        page = fetcher.get(self.spec.url)
        if self.listed_as:
            url = self.listed_as(page.body)
            page = fetcher.get(url) if url else replace(page, body=b"")
        body = json.dumps(self.read(page.body), ensure_ascii=False).encode()
        return [FetchResult(page.url, page.status, "application/json", body)]

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[BloomRecord]:
        entries: list[Entry] = json.loads(document.body)
        if not entries:
            raise PermanentExtractError(f"{self.spec.name}に、日付のある咲き具合が1つも見つからない")
        newest = {
            (record.guide, record.spot, record.variety, record.observed_on): record
            for entry in reversed(entries)
            if date.fromisoformat(entry["on"]) <= context.today
            for record in _records(entry, self.link or document.url, self.split_by_kind, self.cells)
        }
        return BloomReports(newest.values(), since=min(date.fromisoformat(entry["on"]) for entry in entries))


def _spec(slug: str, name: str, url: str, attribution: str, notes: str) -> SourceSpec:
    return SourceSpec(
        slug=slug,
        name=name,
        url=url,
        fetch_method="html",
        license=SITE_FACTS_LICENSE,
        attribution=attribution,
        commercial_use="allowed",
        permission_required=False,
        fetch_interval=timedelta(days=1),
        open_data=False,
        notes=f"日付、場所、咲き具合の段階だけを使う。文章と写真は使わない。{notes}（2026-12-28に確認）",
    )


KASUMIGAURA_LIST = "https://www.city.tsuchiura.lg.jp/kasumigaurasogokoen/ohana-joho/koennai-kaika-jokyo/"
TORIDE_LIST = "https://www.city.toride.ibaraki.jp/bunkakatsudo/kanko/oshirase/index.html"
SHIMOTSUMA_LIST = "https://www.shimotsuma-kankou.jp/news/"

KASUMIGAURA_BLOOM = BloomAdapter(
    _spec(
        "tsuchiura-kasumigaura-bloom",
        "土浦市「公園内お花開花状況」",
        KASUMIGAURA_LIST,
        "土浦市「公園内お花開花状況」",
        "サイトは無断の複製と転用を禁じ、リンクは原則トップページと書いている",
    ),
    read=read_kasumigaura,
    listed_as=lambda html: newest_by_year(html, KASUMIGAURA_LIST, re.compile("公園内.*開花状況")),
    split_by_kind=True,
    link="https://www.city.tsuchiura.lg.jp/",
)
RYUGASAKI_BLOOM = BloomAdapter(
    _spec(
        "ryugasaki-bloom",
        "龍ケ崎市「市内の桜 開花情報」",
        "https://www.city.ryugasaki.ibaraki.jp/kanko/kankokyokai/kankospot/park/kaikajyouhou.html",
        "龍ケ崎市「市内の桜 開花情報」",
        "サイトは文書と画像の無断使用を禁じ、リンクは自由",
    ),
    read=read_ryugasaki,
    cells=True,
)
TORIDE_BLOOM = BloomAdapter(
    _spec(
        "toride-bloom",
        "取手市「市庁舎河津桜開花情報」",
        TORIDE_LIST,
        "取手市「市庁舎河津桜開花情報」",
        "サイトは無断の転載を禁じ、リンクは原則トップページと書いている",
    ),
    read=read_toride,
    listed_as=lambda html: newest_by_year(html, TORIDE_LIST, re.compile("市庁舎河津桜開花情報")),
    link="https://www.city.toride.ibaraki.jp/",
)
SHIMOTSUMA_BLOOM = BloomAdapter(
    _spec(
        "shimotsuma-bloom",
        "下妻市観光協会「花のまちしもつま 開花情報」",
        SHIMOTSUMA_LIST,
        "下妻市観光協会「花のまちしもつま 開花情報」",
        "サイトは個々のページへの直接のリンクを遠慮するよう書いている",
    ),
    read=read_shimotsuma,
    listed_as=lambda html: first_listed(html, SHIMOTSUMA_LIST, re.compile("花のまちしもつま.*開花情報")),
    cells=True,
    link="https://www.shimotsuma-kankou.jp/",
)
BLOOM_ADAPTERS = (KASUMIGAURA_BLOOM, RYUGASAKI_BLOOM, TORIDE_BLOOM, SHIMOTSUMA_BLOOM)
