import io
from datetime import date, time

import httpx
import openpyxl
import pytest

from tsukuba_pipeline.adapters.base import ExtractContext
from tsukuba_pipeline.adapters.event_pages import page_facts
from tsukuba_pipeline.adapters.tsukuba_library import LIBRARY_EVENTS_URL, library_programs
from tsukuba_pipeline.adapters.tsukuba_monthly import INDEX_URL, TSUKUBA_MONTHLY
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.reconcile import compare, snapshot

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


TWICE = "第1部：10時30分から10時50分まで<br>第2部：11時00分から11時20分まで"
TWICE_LISTED = "1/16,22\n10:30-10:50,\n11:00-11:20"
PARTS = [(time(10, 30), time(10, 50)), (time(11), time(11, 20))]


def baby_times(days: str, *rows: tuple[str, str], when: str = "原則毎月第三金曜日"):
    page = REGULAR + program("2", "おはなしぶんぶん（乳幼児向けおはなし会）", ("開催日", when), *rows)
    [record] = events([listed("おはなしぶんぶん", days)], library=page)
    return [(o.starts_on.day, o.start_time, o.end_time) for o in record.occurrences]


def test_two_times_of_several_days_are_two_sessions_of_each_day_when_the_library_numbers_the_same_two_as_parts():
    assert baby_times(TWICE_LISTED, ("時間", TWICE)) == [(day, *part) for day in (16, 22) for part in PARTS]


@pytest.mark.parametrize(
    ("days", "rows"),
    [
        (TWICE_LISTED, []),
        (TWICE_LISTED, [("時間", "10時30分から10時50分まで")]),
        (TWICE_LISTED, [("時間", "第1部：10時30分から10時50分まで<br>第2部：13時00分から13時20分まで")]),
        (TWICE_LISTED, [("時間", TWICE + "<br>第二金曜日は第1部のみ")]),
        (TWICE_LISTED, [("受付時間", TWICE)]),
        ("1/16,22", [("時間", TWICE)]),
        ("1/16\n10:30-10:50\n1/22\n11:00-11:20", [("時間", TWICE)]),
        ("1/16,22\n受付10:30-10:50,\n11:00-11:20", [("時間", TWICE)]),
    ],
)
def test_two_times_of_several_days_stay_empty_when_the_library_does_not_confirm_that_every_day_has_both(days, rows):
    assert baby_times(days, *rows) == [(16, None, None), (22, None, None)]


def test_the_parts_of_a_one_time_program_are_not_given_to_a_list_of_days():
    when = "令和81年1月16日、22日"
    assert baby_times(TWICE_LISTED, ("時間", TWICE), when=when) == [(16, None, None), (22, None, None)]


UNREAD_LIBRARY = [OSError("reset"), "<p>準備中</p>"]


@pytest.mark.parametrize("library", UNREAD_LIBRARY)
def test_the_sessions_the_library_confirmed_are_kept_on_a_day_its_page_is_not_read_until_the_list_drops_them(library):
    def baby(days: str, library: str | Exception):
        [record] = events([listed("おはなしぶんぶん", days)], library=library)
        return record

    title = "おはなしぶんぶん（乳幼児向けおはなし会）"
    read = baby(TWICE_LISTED, REGULAR + program("2", title, ("開催日", "原則毎月第三金曜日"), ("時間", TWICE)))
    unread, dropped = baby(TWICE_LISTED, library), baby("1/16,22", library)
    assert (set(unread.flags), dropped.flags) == ({"page_unread", "hours_unread"}, ["page_unread"])
    assert "occurrences" not in compare(unread, snapshot(read), {}, TODAY).plan.updates
    assert "occurrences" in compare(dropped, snapshot(read), {}, TODAY).plan.updates


@pytest.mark.parametrize(
    "row",
    [
        listed("おはなしぶんぶん", "1/16-22\n10:30-10:50,\n11:00-11:20"),
        listed("おはなしぶんぶん", "1/16,22\n10:30-10:50"),
        listed("講座", TWICE_LISTED, venue="市役所", organizer="広聴室"),
        listed("講座", TWICE_LISTED, page="https://example.org/b.html"),
    ],
)
def test_an_event_whose_sessions_the_library_page_would_not_confirm_anyway_is_not_waiting_for_hours(row):
    [record] = events([row], library=OSError("reset"))
    assert "hours_unread" not in record.flags


def test_the_time_in_the_list_is_kept_when_it_is_the_only_one_even_if_the_library_page_differs():
    assert baby_times("1/16,22\n14:00-14:20", ("時間", TWICE)) == [
        (16, time(14), time(14, 20)),
        (22, time(14), time(14, 20)),
    ]


def test_a_cancelled_story_time_keeps_the_ages_and_the_link_it_had_before_its_name_gained_the_mark():
    [story] = events([listed("【中止】おはなし会", "1/10,17")])
    assert (story.event_status, story.audiences) == ("cancelled", ["3歳から小学校低学年向け"])
    assert story.official_url == LIBRARY_EVENTS_URL + "#1"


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


def one(name: str, days: str, *programs: str, **listing: str):
    [record] = events([listed(name, days, **listing)], library=REGULAR + "".join(programs))
    return record


@pytest.mark.parametrize(
    "rows",
    [
        [("その他", "中学生以下は入場無料、一般500円")],
        [("その他", "参加費無料（材料費500円）")],
        [("その他", "参加費無料、材料費500円")],
        [("参加費", "無料"), ("材料費", "500円")],
        [("参加費", "無" * 121)],
    ],
)
def test_a_library_event_with_any_condition_or_other_charge_is_not_called_free(rows):
    record = one("工作教室", "1/10", program("3", "工作教室", ("開催日", "令和81年1月10日"), *rows))
    assert record.official_url == LIBRARY_EVENTS_URL + "#3"
    assert record.is_free is not True


def test_a_separate_material_charge_is_shown_with_the_fee():
    rows = [("開催日", "令和81年1月10日"), ("参加費", "無料"), ("材料費", "500円")]
    record = one("工作教室", "1/10", program("3", "工作教室", *rows))
    assert (record.fee_text, record.is_free) == ("無料 材料費：500円", False)


@pytest.mark.parametrize("days", ["1月10日(土曜日)", "2099年1月10日", "未定", "令和81年2月30日"])
def test_a_program_whose_days_cannot_be_read_is_neither_regular_nor_matched_and_does_not_hide_the_others(days):
    unclear = program("3", "工作教室", ("開催日", days))
    assert one("工作教室", "1/10", unclear, STORY).official_url is None
    assert one("おはなし会", "1/10", unclear, STORY).is_free is True


def test_a_story_time_held_elsewhere_by_the_library_does_not_get_the_central_librarys_facts():
    record = one("おはなし会", "1/10", STORY, venue="小野川交流センター")
    assert (record.audiences, record.fee_text, record.official_url) == ([], None, None)


def test_two_lectures_on_the_same_day_are_not_taken_for_each_other_and_an_empty_venue_proves_nothing():
    lecture = program("3", "健康づくり講演会", ("開催日", "令和81年1月10日"), ("場所", LIBRARY), ("対象", "大人"))
    assert one("人権講演会", "1/10", lecture).audiences == []
    assert one("アルスホール上映会", "1/30", MOVIE, venue="").official_url is None


def test_short_dates_after_a_full_one_belong_to_the_same_year_and_month():
    rows = [("開催日", "令和81年1月10日(土曜日)、17日(土曜日)、2月7日(土曜日)"), ("対象", "大人")]
    assert one("工作教室", "1/10,17\n2/7", program("3", "工作教室", *rows)).audiences == ["大人"]


def test_a_name_with_brackets_matches_whether_or_not_the_other_list_has_them():
    assert one("おはなしぶんぶん（乳幼児向けおはなし会）", "1/16", BABY).audiences == ["0歳から"]


def test_an_event_the_library_page_no_longer_lists_counts_as_read_so_its_old_facts_are_removed():
    assert one("おはなし会", "1/10", BABY).flags == ["page_read"]


def test_a_library_page_without_any_program_counts_as_unread_because_its_layout_must_have_changed():
    [record] = events([listed("おはなし会", "1/10")], library="<p>準備中</p>")
    assert record.flags == ["page_unread"]


def test_an_event_that_has_no_page_to_read_is_not_marked_so_a_link_removed_from_the_sheet_is_removed_here_too():
    [record] = events([listed("講座", "1/10", venue="市役所", organizer="広聴室")])
    assert record.flags == []


def test_two_events_that_share_a_page_each_get_the_facts_of_their_own_session():
    page = """<h4>第4回 蕎麦打ち体験講座</h4><h5>参加費</h5><p>500円</p>
    <h4>第5回 スポーツ体験講座</h4><h5>参加費</h5><p>無料</p>"""
    url = CITY + "a.html"
    fourth, fifth = events(
        [
            listed("講座第4回 蕎麦打ち体験講座", "1/10", "市役所", "課", url),
            listed("講座第5回 スポーツ体験講座", "1/11", "市役所", "課", url),
        ],
        a=page,
    )
    assert (fourth.fee_text, fifth.fee_text) == ("500円", "無料")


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


SOBA = "<h4>第4回 蕎麦打ち体験講座</h4><h5>対象</h5><p>大人</p>"
SPORT = "<h4>第5回 スポーツ体験講座</h4>"
FEE_500 = "<h5>参加費</h5><p>500円</p>"
FREE = "<h5>参加費</h5><p>無料</p>"


def test_a_session_that_states_no_fee_does_not_take_the_fee_of_another_session():
    assert page_facts((SOBA + FEE_500 + SPORT + "<p>紹介</p>").encode(), "第5回 スポーツ体験講座")["fee"] is None
    assert page_facts(f"{SOBA}<div>{SPORT}{FREE}</div>".encode(), "第4回 蕎麦打ち体験講座") == {
        "audience": "大人",
        "fee": None,
        "categories": [],
    }


def test_a_fact_stated_once_for_all_sessions_fills_what_the_session_leaves_out():
    page = f"<h4>参加費</h4><p>無料</p>{SOBA}{FEE_500}{SPORT}<h5>対象</h5><p>小学生</p>"
    facts = page_facts(page.encode(), "第5回 スポーツ体験講座")
    assert (facts["audience"], facts["fee"]) == ("小学生", "無料")


def test_the_session_is_found_even_when_the_title_of_the_series_is_a_heading_too():
    page = f"<h2>つくば市民大学連続講座</h2>{SOBA}{FEE_500}{SPORT}{FREE}"
    assert page_facts(page.encode(), "つくば市民大学連続講座 第5回 スポーツ体験講座")["fee"] == "無料"


def test_the_condition_of_another_term_is_never_used():
    page = "<h3>令和81年度つくひな冬学級 参加対象者</h3><p>1月に生後2か月から</p>"
    assert page_facts(page.encode(), "乳児家庭教育学級「つくひな」秋学級")["audience"] is None
    assert page_facts(page.encode())["audience"] is None


def test_the_plain_audience_label_wins_over_the_looser_ones():
    page = "<h3>対象</h3><p>市民</p><h3>主な対象</h3><p>小学生</p>"
    assert page_facts(page.encode())["audience"] == "市民"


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
