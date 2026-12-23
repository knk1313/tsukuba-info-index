import io
from datetime import date

import httpx
import openpyxl
import pytest

from tsukuba_pipeline.adapters.base import ExtractContext
from tsukuba_pipeline.adapters.event_pages import page_facts
from tsukuba_pipeline.adapters.tsukuba_library import LIBRARY_EVENTS_URL, library_programs
from tsukuba_pipeline.adapters.tsukuba_monthly import INDEX_URL, TSUKUBA_MONTHLY
from tsukuba_pipeline.http import FetchResult

TODAY = date(2099, 1, 5)
CITY = "https://www.city.tsukuba.lg.jp/"
SHEET_URL = CITY + "e.xlsx"
HEADER = ["イベント等の名称", "実施日初日", "実施日", "場所", "問い合わせ先", "電話番号等", "ページURL"]
LIBRARY = "つくば市立中央図書館"


def program(anchor: str, title: str, *rows: tuple[str, str]) -> str:
    cells = "".join(f"<tr><th><strong>{label}</strong></th><td><p>{value}</p></td></tr>" for label, value in rows)
    return f'<p><a id="{anchor}" name="{anchor}"><b>{title}</b></a></p><hr><p>紹介</p><table>{cells}</table>'


REGULAR = "<h4>定期開催イベント</h4><p>※定期イベントは申込み不要・無料</p>"
STORY = program("1", "おはなし会", ("対象", "3歳から小学校低学年向け"), ("開催日", "毎週土曜日15時00分から"))
BABY = program("2", "おはなしぶんぶん（乳幼児向けおはなし会）", ("対象", "0歳から"), ("開催日", "原則毎月第三金曜日"))
LUNCH = program(
    "10",
    "給食はかせ×ライブラリーピクニック",
    ("開催日", "令和81年1月10日(土曜日) 10時から12時まで"),
    ("場所", f"{LIBRARY}、アルスホール"),
    ("主な対象", "市内児童生徒とその保護者及び市民"),
    ("その他", "申込不要、参加費無料"),
)
MOVIE = program(
    "movie",
    "アルスホール映画上映会～世界名作劇場～",
    ("開催日", "令和81年1月30日(金曜日)"),
    ("場所", f"{LIBRARY}2階 アルスホール"),
    ("その他", "参加費無料、入退場自由"),
)
PAGE = REGULAR + LUNCH + MOVIE + STORY + BABY


def sheet(*rows: list) -> bytes:
    book = openpyxl.Workbook()
    book.active.append(["2099年1月1日現在"])
    book.active.append(HEADER)
    for row in rows:
        book.active.append(row)
    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()


def listed(name: str, days: str, venue: str = LIBRARY, organizer: str = "中央図書館", page: str | None = None) -> list:
    return [name, None, days, venue, organizer, "029-000-0000", page]


class Site:
    def __init__(self, rows: list[list], pages: dict[str, str | Exception]) -> None:
        self.pages: dict = {
            INDEX_URL: '<a href="/mayor/kishakaiken/R81/index.html">令和81年</a>',
            CITY + "mayor/kishakaiken/R81/index.html": '<a href="/mayor/kishakaiken/R81/9.html">1月</a>',
            CITY + "mayor/kishakaiken/R81/9.html": '<a href="/e.xlsx">イベント情報</a>',
            SHEET_URL: sheet(*rows),
            **pages,
        }
        self.requested: list[str] = []

    def get(self, url: str) -> FetchResult:
        self.requested.append(url)
        page = self.pages[url]
        if isinstance(page, Exception):
            raise page
        return FetchResult(url, 200, "text/html", page if isinstance(page, bytes) else page.encode())


def events(rows: list[list], library: str | Exception = PAGE, **pages: str) -> list:
    site = Site(rows, {LIBRARY_EVENTS_URL: library, **{CITY + path + ".html": page for path, page in pages.items()}})
    [document] = TSUKUBA_MONTHLY.fetch(site)
    return list(TSUKUBA_MONTHLY.extract(document, ExtractContext(today=TODAY)))


def test_a_regular_story_time_gets_its_ages_the_free_entry_and_a_link_to_its_place_on_the_library_page():
    story, baby = events([listed("おはなし会", "1/10,17"), listed("おはなしぶんぶん", "1/16,22")])
    assert (story.audiences, story.fee_text, story.is_free) == (["3歳から小学校低学年向け"], "無料", True)
    assert story.official_url == LIBRARY_EVENTS_URL + "#1"
    assert (baby.audiences, baby.official_url) == (["0歳から"], LIBRARY_EVENTS_URL + "#2")


def test_a_one_time_event_is_matched_by_its_day_and_name_although_the_two_lists_word_the_name_differently():
    lunch, movie = events(
        [
            listed(f"つくば給食はかせ×ライブラリーピクニックin{LIBRARY}", "1/10", organizer="給食センター"),
            listed("アルスホール上映会", "1/30", venue="アルスホール"),
        ]
    )
    assert (lunch.audiences, lunch.fee_text) == (["市内児童生徒とその保護者及び市民"], "参加費無料")
    assert (movie.audiences, movie.is_free) == ([], True)
    assert movie.official_url == LIBRARY_EVENTS_URL + "#movie"


def test_an_entry_left_from_another_day_and_an_event_of_another_venue_are_not_used():
    other_day, other_place, only_same_day = events(
        [
            listed("アルスホール上映会", "1/31", venue="アルスホール"),
            listed("おはなし会", "1/10", venue="ノバホール", organizer="財団"),
            listed("朗読会", "1/30"),
        ]
    )
    for record in (other_day, other_place, only_same_day):
        assert (record.audiences, record.fee_text, record.official_url) == ([], None, None)


def test_a_library_page_that_cannot_be_read_does_not_stop_the_events_and_marks_them_unread():
    [record] = events([listed("おはなし会", "1/10")], library=httpx.ReadError("reset"))
    assert (record.name, record.fee_text, record.flags) == ("おはなし会", None, ["page_unread"])


def test_a_regular_event_is_not_called_free_when_the_page_no_longer_says_so():
    [record] = events([listed("おはなし会", "1/10")], library=STORY)
    assert (record.fee_text, record.is_free) == (None, None)


def test_the_library_page_is_not_requested_when_no_event_is_held_by_or_at_the_library():
    site = Site([listed("講座", "1/10", venue="市役所", organizer="広聴室")], {})
    TSUKUBA_MONTHLY.fetch(site)
    assert LIBRARY_EVENTS_URL not in site.requested


def test_the_citys_own_pages_are_read_but_pages_of_other_organizations_are_only_linked():
    own, other = events(
        [
            listed("講座", "1/10", venue="市役所", organizer="広聴室", page=CITY + "a.html"),
            listed("公演", "1/10", venue="ホール", organizer="財団", page="https://example.org/b.html"),
        ],
        a="<h3>参加費</h3><p>無料</p><h3>令和81年度 参加対象者</h3><p>生後2か月から10か月のお子さんの保護者</p>",
    )
    assert (own.is_free, own.audiences) == (True, ["生後2か月から10か月のお子さんの保護者"])
    assert (other.official_url, other.flags) == ("https://example.org/b.html", ["page_unread"])


def test_a_page_with_several_sessions_gives_only_the_facts_of_the_session_the_event_names():
    page = """<h2>連続講座</h2>
    <div><h4>第4回 蕎麦打ち体験講座</h4><h5>参加費</h5><p>500円</p></div>
    <div><h4><a>第5回</a>&nbsp;スポーツ体験講座～モルック＆カーレット～</h4><h5>参加費</h5><p>無料</p></div>"""
    assert page_facts(page.encode())["fee"] is None
    assert page_facts(page.encode(), "連続講座第5回 スポーツ体験講座~モルック&カーレット~")["fee"] == "無料"


def test_the_audience_of_the_term_the_event_names_is_used_when_the_page_lists_one_for_each_term():
    page = """<h3>令和81年度つくひな冬学級 参加対象者</h3><p>1月に生後2か月から</p>
    <h3>令和81年度つくひな秋学級 参加対象者</h3><p>9月に生後2か月から</p>"""
    assert page_facts(page.encode(), "乳児家庭教育学級「つくひな」冬学級")["audience"] == "1月に生後2か月から"
    assert page_facts(page.encode(), "乳児家庭教育学級「つくひな」")["audience"] is None


def test_a_heading_that_repeats_the_event_name_without_facts_under_it_leaves_the_rest_of_the_page_readable():
    page = "<h2>自分らしく生きる、働く。</h2><p>紹介</p><h2>参加費</h2><p>無料</p>"
    assert page_facts(page.encode(), "セミナー「自分らしく生きる、働く。」")["fee"] == "無料"


@pytest.mark.parametrize("page", ["", "<table><tr><th>対象</th><td>大人</td></tr></table>", '<a name="1">題</a>'])
def test_tables_without_a_titled_anchor_and_anchors_without_a_table_are_not_programs(page):
    assert library_programs(page.encode()) == []
