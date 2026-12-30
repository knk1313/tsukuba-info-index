import io
from datetime import date, time

import openpyxl
import pytest

from tsukuba_pipeline.adapters.tsukuba_monthly import (
    INDEX_URL,
    TSUKUBA_MONTHLY,
    event_days,
    latest_pages,
    parse_tsukuba_monthly,
    spreadsheet_url,
    year_index_urls,
)
from tsukuba_pipeline.http import FetchResult

AS_OF = date(2026, 12, 8)
HEADER = ["イベント等の名称", "実施日初日", "実施日", "場所", "問い合わせ先", "電話番号等", "ページURL"]


def workbook(*rows) -> bytes:
    book = openpyxl.Workbook()
    book.active.append(["つくば市イベント情報（2026年12月～2027年1月）"])
    book.active.append([None, None, None, None, None, None, "  2026年12月8日現在"])
    book.active.append(HEADER)
    for row in rows:
        book.active.append(row)
    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()


def days(text: str) -> list[tuple[date, date]]:
    return event_days(text, AS_OF)[0]


def test_a_single_day_is_read_with_the_year_closest_to_the_day_the_sheet_was_made():
    assert days("12/8\n18:30") == [(date(2026, 12, 8), date(2026, 12, 8))]
    assert days("1/13\n18:30") == [(date(2027, 1, 13), date(2027, 1, 13))]
    assert days("10/10") == [(date(2026, 10, 10), date(2026, 10, 10))]


def test_days_listed_after_a_month_are_separate_days_of_that_month():
    assert days("12/5,12,19,26,27\n15:00-15:30") == [
        (date(2026, 12, d), date(2026, 12, d)) for d in (5, 12, 19, 26, 27)
    ]
    assert days("12/18,24\n10:30-10:50,\n11:00-11:20") == [
        (date(2026, 12, 18), date(2026, 12, 18)),
        (date(2026, 12, 24), date(2026, 12, 24)),
    ]


def test_a_range_is_one_period_and_may_end_in_a_later_month_or_the_next_year():
    assert days("12/11-20\n平日15:00-22:00") == [(date(2026, 12, 11), date(2026, 12, 20))]
    assert days("11/28-2/26") == [(date(2026, 11, 28), date(2027, 2, 26))]


def test_a_list_may_mix_single_days_and_ranges_in_any_order_and_loses_none_of_them():
    def on(first: date, last: date | None = None) -> tuple[date, date]:
        return first, last or first

    assert days("1/9-11,17\n10:00-15:00") == [on(date(2027, 1, 9), date(2027, 1, 11)), on(date(2027, 1, 17))]
    assert days("1/9・16・23~25") == [
        on(date(2027, 1, 9)),
        on(date(2027, 1, 16)),
        on(date(2027, 1, 23), date(2027, 1, 25)),
    ]
    assert days("12/12-13,19-20,2/6") == [
        on(date(2026, 12, 12), date(2026, 12, 13)),
        on(date(2026, 12, 19), date(2026, 12, 20)),
        on(date(2027, 2, 6)),
    ]


def test_a_day_after_a_range_that_ends_in_the_next_month_belongs_to_that_month():
    assert days("12/26-1/5,9") == [(date(2026, 12, 26), date(2027, 1, 5)), (date(2027, 1, 9), date(2027, 1, 9))]


def test_a_range_written_backwards_gives_only_its_first_day():
    assert days("1/20-15,27") == [(date(2027, 1, 20), date(2027, 1, 20)), (date(2027, 1, 27), date(2027, 1, 27))]


def test_numbered_parts_for_several_venues_are_all_read_and_a_list_may_run_on_to_the_next_month():
    assert days("(1)小田城跡歴史ひろば案内所:\n10/10-12/6\n\n(2)谷田部郷土資料館:\n12/17-2/7\n\n9:00-16:30") == [
        (date(2026, 10, 10), date(2026, 12, 6)),
        (date(2026, 12, 17), date(2027, 2, 7)),
    ]
    assert days("(1)1/19,26,\n2/2,9\n(2)1/27,\n2/3") == [
        (date(2027, 1, 19), date(2027, 1, 19)),
        (date(2027, 1, 26), date(2027, 1, 26)),
        (date(2027, 1, 27), date(2027, 1, 27)),
        (date(2027, 2, 2), date(2027, 2, 2)),
        (date(2027, 2, 3), date(2027, 2, 3)),
        (date(2027, 2, 9), date(2027, 2, 9)),
    ]


def times(text: str) -> list[tuple[time | None, time | None]]:
    return event_days(text, AS_OF)[1]


def test_the_only_time_of_a_cell_is_the_time_of_every_day_in_it():
    assert times("12/8\n18:30") == [(time(18, 30), None)]
    assert times("12/13\n14:00ｰ16:00") == [(time(14, 0), time(16, 0))]
    assert times("12/5,12,19\n15:00-15:30") == [(time(15, 0), time(15, 30))]


def test_two_separate_times_on_a_single_day_are_two_sessions_of_that_day():
    assert times("1/10\n10:00-12:00,\n13:00-15:00") == [(time(10), time(12)), (time(13), time(15))]
    assert times("1/30\n第1回10:00上映開始\n第2回14:00上映開始\n（各上映30分前開場）") == [
        (time(10), None),
        (time(14), None),
    ]
    assert times("1/10(日)\n13:00-15:00、10:00-12:00") == [(time(10), time(12)), (time(13), time(15))]


@pytest.mark.parametrize(
    "text",
    [
        "12/18,24\n10:30-10:50,\n11:00-11:20",
        "12/11-20\n平日15:00-22:00,\n土日11:00-22:00",
        "1/10\n10:00-12:00,\n11:00-15:00",
        "1/10\n12:00-10:00,\n13:00-15:00",
        "1/10\n(1)10:00-12:00\n(2)13:00-15:00",
        "1/10\n①10:00-12:00\n②13:00-15:00",
        "1/10\n小学生10:00-12:00\n中学生13:00-15:00",
        "1/10\n受付9:30-10:00,\n10:00-12:00",
        "1/10\n開場13:30\n開演14:00",
        "1/10\n25:00-26:00,\n13:00-15:00",
        "1/10\n10:00 12:00",
        "1/10\n10:00\n12:00",
        "1/10\n10:00 13:00-15:00",
        "1/10\n10:00開始\n12:00終了",
        "11/28-2/26",
    ],
)
def test_several_times_stay_empty_when_the_days_the_groups_or_the_places_they_belong_to_can_be_read_differently(text):
    assert times(text) == []


@pytest.mark.parametrize(
    "text",
    [
        "1/10\n受付9:30-",
        "1/10\n受付 9:30",
        "1/10\n9:30受付開始",
        "1/10\n9:30から受付",
        "1/10\n開場13:30",
        "1/10\n開場\n13:30",
        "1/10\n受付\n9:30-",
        "1/10\n13:30\n開場",
        "1/10\n10:00頃",
    ],
)
def test_the_only_time_of_a_cell_is_not_used_when_it_is_the_time_of_the_reception_or_the_doors_or_is_approximate(text):
    assert times(text) == []


@pytest.mark.parametrize(
    "text", ["1/10\n17:00まで", "1/10\n~17:00", "1/10\n12:00終了", "1/10\n12:00 終了予定", "1/10\n終了12:00"]
)
def test_the_only_time_of_a_cell_is_not_used_when_it_is_the_time_the_event_ends(text):
    assert times(text) == []


def test_a_long_vowel_mark_at_the_end_of_a_word_before_the_time_is_not_a_dash():
    assert times("1/10\nセミナー 14:00") == [(time(14), None)]


def test_until_after_a_range_is_only_a_way_to_write_the_range():
    assert times("1/10\n10:00-12:00まで") == [(time(10), time(12))]


def test_two_starts_need_a_comma_or_a_word_between_them_since_a_lost_dash_would_make_them_one_range():
    assert times("1/10\n10:00,14:00") == [(time(10), None), (time(14), None)]
    assert times("1/10\n10:00-12:00\n13:00-15:00") == [(time(10), time(12)), (time(13), time(15))]


def test_a_note_that_the_doors_open_some_minutes_before_does_not_hide_the_time_written_below_it():
    assert times("1/10\n(30分前開場)\n14:00") == [(time(14), None)]


def test_a_word_about_the_reception_that_names_no_time_does_not_hide_the_time_of_the_event():
    assert times("1/10\n14:00-16:00\n（30分前受付）") == [(time(14), time(16))]


def test_a_row_with_two_times_on_one_day_becomes_one_event_with_two_sessions_and_keeps_its_key():
    def read(cell: str):
        row = ["給食はかせ", 46032, cell, "つくば市立中央図書館アルスホール", None, None, None]
        [record] = parse_tsukuba_monthly(workbook(row), date(2026, 12, 21))
        return record

    twice = read("1/10\n10:00-12:00,\n13:00-15:00")
    assert [(o.starts_on, o.start_time, o.end_time) for o in twice.occurrences] == [
        (date(2027, 1, 10), time(10), time(12)),
        (date(2027, 1, 10), time(13), time(15)),
    ]
    assert twice.external_key == read("1/10").external_key


def test_text_without_a_month_and_day_and_impossible_days_give_no_days():
    assert days("随時") == []
    assert days("2/30") == []
    assert days("") == []


def test_a_row_becomes_an_event_in_tsukuba_with_its_days_venue_organizer_and_page():
    body = workbook(
        [
            "第19回つくばで第九",
            46385,
            "12/29\n15:00",
            "ノバホール",
            "つくば文化振興財団",
            "029-856-7007",
            "https://example.org/daiku",
        ],
    )
    [record] = parse_tsukuba_monthly(body, date(2026, 12, 21))
    assert (record.name, record.city_slug, record.venue_name) == ("第19回つくばで第九", "tsukuba", "ノバホール")
    assert record.organizer_name == "つくば文化振興財団"
    assert (record.source_url, record.official_url) == ("https://example.org/daiku", "https://example.org/daiku")
    [day] = record.occurrences
    assert (day.starts_on, day.ends_on, day.start_time, day.end_time) == (
        date(2026, 12, 29),
        date(2026, 12, 29),
        time(15, 0),
        None,
    )


def test_a_row_without_a_page_points_to_the_press_conference_pages_and_has_no_official_page():
    body = workbook(
        ["おはなし会", 46361, "12/26,27\n15:00-15:30", "つくば市立中央図書館", "中央図書館", "029-856-4311", None]
    )
    [record] = parse_tsukuba_monthly(body, date(2026, 12, 21))
    assert record.source_url == INDEX_URL
    assert record.official_url is None


def test_days_that_have_passed_are_dropped_and_a_row_with_none_left_is_skipped():
    body = workbook(
        ["おはなし会", 46361, "12/5,12,19,26,27\n15:00-15:30", "つくば市立中央図書館", "中央図書館", None, None],
        ["終わった講座", 46364, "12/8\n18:30", "市役所", "生涯学習推進課", None, None],
    )
    [record] = parse_tsukuba_monthly(body, date(2026, 12, 21))
    assert [o.starts_on.day for o in record.occurrences] == [26, 27]


def test_the_first_day_column_is_used_when_the_days_cannot_be_read_with_its_year_corrected_the_same_way():
    body = workbook(["年明けの催し", 46031, "くわしくは問い合わせ", "市役所", "広聴室", None, None])
    [record] = parse_tsukuba_monthly(body, date(2026, 12, 21))
    assert [(o.starts_on, o.ends_on) for o in record.occurrences] == [(date(2027, 1, 9), date(2027, 1, 9))]


def test_the_same_name_on_other_days_is_another_event_and_an_event_keeps_its_key_next_month():
    body = workbook(
        ["おはなし会", 46361, "12/26,27", "中央図書館", None, None, None],
        ["おはなし会", 46031, "1/9,16", "中央図書館", None, None, None],
        ["駅前イルミネーション", 46354, "11/28-2/26", "研究学園駅前", None, None, None],
    )
    first = parse_tsukuba_monthly(body, date(2026, 12, 1))
    assert len({r.external_key for r in first}) == 3
    later = parse_tsukuba_monthly(
        workbook(["駅前イルミネーション", 46354, "11/28-2/26", "研究学園駅前", None, None, None]), date(2027, 1, 20)
    )
    assert later[0].external_key == first[2].external_key


def test_blank_rows_and_the_notes_under_the_table_are_not_events():
    body = workbook(
        ["第19回つくばで第九", 46385, "12/29", "ノバホール", None, None, None],
        [None, None, None, None, None, None, None],
        ["研究機関イベント情報はこちらからご覧ください", None, None, None, None, None, None],
    )
    assert [r.name for r in parse_tsukuba_monthly(body, date(2026, 12, 21))] == ["第19回つくばで第九"]


def test_line_breaks_and_wide_spaces_in_names_and_venues_become_single_spaces():
    body = workbook(
        [
            "つくばアートスタジオたみやま　オープニング",
            46375,
            "12/29",
            "(1)大穂交流センター\n(2)みどりのプール",
            None,
            None,
            None,
        ]
    )
    [record] = parse_tsukuba_monthly(body, date(2026, 12, 21))
    assert record.name == "つくばアートスタジオたみやま オープニング"
    assert record.venue_name == "(1)大穂交流センター (2)みどりのプール"


def places(days: str, venue: str, today: date = date(2026, 12, 21)):
    row = ["文化財巡回企画展", 46305, days, venue, None, None, None]
    [record] = parse_tsukuba_monthly(workbook(row), today)
    return record


TOUR_DAYS = "(1)小田城跡歴史ひろば案内所:\n10/10-12/6\n\n(2)谷田部郷土資料館:\n12/17-2/7\n\n9:00-16:30"
TOUR_PLACES = "(1)小田城跡歴史ひろば案内所\n(2)谷田部郷土資料館"


def test_a_numbered_place_is_left_out_once_the_days_with_its_number_have_passed_and_the_event_keeps_its_key():
    both = places(TOUR_DAYS, TOUR_PLACES, date(2026, 12, 6))
    assert both.venue_name == "(1)小田城跡歴史ひろば案内所 (2)谷田部郷土資料館"
    second = places(TOUR_DAYS, TOUR_PLACES)
    assert second.venue_name == "谷田部郷土資料館"
    assert [(o.starts_on, o.ends_on) for o in second.occurrences] == [(date(2026, 12, 17), date(2027, 2, 7))]
    assert second.external_key == both.external_key


@pytest.mark.parametrize(
    ("days", "venue"),
    [
        ("(1)1/19,26,\n2/2,9\n(2)1/27,\n2/3", "(1)大穂交流センター\n(2)みどりのプール"),
        ("(1)12/6\n(2)1/17", "(1)大穂交流センター\n(3)みどりのプール"),
        ("(1)12/6\n(2)1/17\n(3)1/18", "(1)大穂交流センター\n(2)みどりのプール"),
        ("(1)みどりのプール:12/6\n(2)大穂交流センター:1/17", "(1)大穂交流センター\n(2)みどりのプール"),
        ("(1)12/6\n(2)未定\n1/17", "(1)大穂交流センター\n(1)みどりのプール"),
        ("12/6\n(1)10:00\n(2)1/17", "(1)大穂交流センター\n(2)みどりのプール"),
        ("12/6,1/17", "(1)大穂交流センター\n(2)みどりのプール"),
        ("(1)12/6\n(2)1/17", "大穂交流センターほか\n(1)和室\n(2)ホール"),
        ("(1)12/6\n(2)1/17", "(1)\n(2)みどりのプール"),
    ],
)
def test_numbered_places_stay_word_for_word_while_more_than_one_is_ahead_or_the_numbers_do_not_pair_up(days, venue):
    assert places(days, venue).venue_name == venue.replace("\n", " ")


TOP = (
    '<a href="/mayor/kishakaiken/R4/index.html">令和4年</a>'
    '<a href="/mayor/kishakaiken/R8/index.html">令和8年</a>'
    '<a href="/mayor/kishakaiken/R6/index.html">令和6年</a>'
)
YEAR = (
    '<a href="https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R8/30145.html">11月</a>'
    '<a href="https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R8/30280.html">12月</a>'
    '<a href="https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R8/29869.html">10月</a>'
)
PAGE = (
    '<a href="//www.city.tsukuba.lg.jp/material/files/group/177/1201_event.pdf">つくば市イベント情報 (PDFファイル)</a>'
    '<a href="//www.city.tsukuba.lg.jp/material/files/group/177/1201_eventexcel.xlsx">'
    "2026年12月-2027年1月イベント情報 (Excelファイル: 27.2KB)</a>"
)


def test_years_are_ordered_by_the_reiwa_year_in_the_link_text_because_the_folder_names_follow_no_rule():
    top = (
        '<a href="/mayor/kishakaiken/R7_1/index.html">令和7年</a>'
        '<a href="/mayor/kishakaiken/reiwa9nen/index.html">令和9年</a>'
        '<a href="/mayor/kishakaiken/R8/index.html">令和8年</a>'
        '<a href="/mayor/kishakaiken/1017114/index.html">令和3年</a>'
        '<a href="/mayor/kishakaiken/1016467/index.html">平成30年</a>'
    )
    assert year_index_urls(top)[:3] == [
        "https://www.city.tsukuba.lg.jp/mayor/kishakaiken/reiwa9nen/index.html",
        "https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R8/index.html",
        "https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R7_1/index.html",
    ]


def test_the_pages_of_a_year_are_ordered_newest_first_by_their_page_number_whatever_the_folder_is_called():
    assert latest_pages(YEAR) == [
        "https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R8/30280.html",
        "https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R8/30145.html",
        "https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R8/29869.html",
    ]
    other = (
        '<a href="/mayor/kishakaiken/reiwa9nen/30500.html">1月</a>'
        '<a href="/mayor/kishakaiken/reiwa9nen/index.html">一覧</a>'
    )
    assert latest_pages(other) == ["https://www.city.tsukuba.lg.jp/mayor/kishakaiken/reiwa9nen/30500.html"]


def test_the_spreadsheet_is_the_excel_link_of_the_event_information_and_a_page_without_one_has_none():
    assert spreadsheet_url(PAGE) == "https://www.city.tsukuba.lg.jp/material/files/group/177/1201_eventexcel.xlsx"
    assert spreadsheet_url('<a href="/material/files/group/177/yosan.pdf">予算案</a>') is None


class FakeFetcher:
    def __init__(self, pages: dict[str, str | bytes]) -> None:
        self.pages = pages
        self.seen: list[str] = []

    def get(self, url: str) -> FetchResult:
        self.seen.append(url)
        body = self.pages[url]
        return FetchResult(
            url=url, status=200, content_type="text/html", body=body if isinstance(body, bytes) else body.encode()
        )


def test_fetching_walks_from_the_index_to_the_newest_page_that_has_a_spreadsheet_and_returns_only_the_spreadsheet():
    base = "https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R8/"
    fetcher = FakeFetcher(
        {
            INDEX_URL: TOP,
            base + "index.html": YEAR,
            base + "30280.html": "<p>予算案の会見</p>",
            base + "30145.html": PAGE,
            "https://www.city.tsukuba.lg.jp/material/files/group/177/1201_eventexcel.xlsx": b"xlsx-bytes",
        }
    )
    document = TSUKUBA_MONTHLY.sheet(fetcher)
    assert document.body == b"xlsx-bytes"
    assert base + "29869.html" not in fetcher.seen


def test_the_source_is_registered_as_open_data_under_cc_by_so_its_events_are_published_without_review():
    spec = TSUKUBA_MONTHLY.spec
    assert (spec.slug, spec.license, spec.open_data, spec.commercial_use) == (
        "tsukuba-monthly-events",
        "CC BY 4.0",
        True,
        "allowed",
    )
    assert spec.fetch_method == "xlsx"


def test_a_new_year_whose_pages_have_no_spreadsheet_yet_falls_back_to_the_pages_of_the_year_before():
    top = '<a href="/mayor/kishakaiken/R9/index.html">令和9年</a><a href="/mayor/kishakaiken/R8/index.html">令和8年</a>'
    base9 = "https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R9/"
    fetcher = FakeFetcher(
        {
            INDEX_URL: top,
            base9 + "index.html": '<a href="/mayor/kishakaiken/R9/30500.html">1月</a>',
            base9 + "30500.html": "<p>年頭の会見</p>",
            "https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R8/index.html": YEAR,
            "https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R8/30280.html": PAGE,
            "https://www.city.tsukuba.lg.jp/material/files/group/177/1201_eventexcel.xlsx": b"xlsx-bytes",
        }
    )
    document = TSUKUBA_MONTHLY.sheet(fetcher)
    assert document.body == b"xlsx-bytes"


def test_finding_no_spreadsheet_at_all_is_an_error_so_a_change_of_the_site_shows_up_as_a_failed_run():
    fetcher = FakeFetcher({INDEX_URL: "<p>ページの作りが変わった</p>"})
    with pytest.raises(LookupError):
        TSUKUBA_MONTHLY.fetch(fetcher)


def test_a_period_that_began_long_before_the_sheet_was_made_is_read_as_the_period_running_now():
    assert days("4/1-3/31") == [(date(2026, 4, 1), date(2027, 3, 31))]
    assert days("5/1-12/27") == [(date(2026, 5, 1), date(2026, 12, 27))]
    assert event_days("10/10-12/6", date(2027, 1, 12))[0] == [(date(2026, 10, 10), date(2026, 12, 6))]


def test_a_period_whose_end_cannot_be_a_day_or_comes_before_its_start_in_the_same_month_keeps_only_the_start():
    assert event_days("12/1-2/30", date(2028, 12, 5))[0] == [(date(2028, 12, 1), date(2028, 12, 1))]
    assert days("12/20-11") == [(date(2026, 12, 20), date(2026, 12, 20))]


def test_weekdays_in_brackets_other_dashes_dots_and_a_leading_year_do_not_hide_days():
    assert days("12/5(土),12(土)") == [(date(2026, 12, 5),) * 2, (date(2026, 12, 12),) * 2]
    assert days("12/5(土)-12/7(月)") == [(date(2026, 12, 5), date(2026, 12, 7))]
    assert days("12/5(土)-7(月・祝)") == [(date(2026, 12, 5), date(2026, 12, 7))]
    assert days("12/11−20") == [(date(2026, 12, 11), date(2026, 12, 20))]
    assert days("12/11・12") == [(date(2026, 12, 11),) * 2, (date(2026, 12, 12),) * 2]
    assert days("2026/12/5-12/7") == [(date(2026, 12, 5), date(2026, 12, 7))]


def test_circled_part_numbers_are_not_read_as_part_of_a_month():
    assert days("①1/19,26\n②1/27") == [(date(2027, 1, d),) * 2 for d in (19, 26, 27)]


def test_two_rows_with_the_same_name_and_first_day_at_different_venues_stay_two_events():
    body = workbook(
        ["ウエルカフェ栄養サロン", 46369, "12/23\n10:00-11:00", "ウエルシアつくば桜店", "健康増進課", None, None],
        ["ウエルカフェ栄養サロン", 46369, "12/23\n14:00-15:00", "ウエルシアつくば学園店", "健康増進課", None, None],
    )
    records = parse_tsukuba_monthly(body, date(2026, 12, 21))
    assert [r.venue_name for r in records] == ["ウエルシアつくば桜店", "ウエルシアつくば学園店"]
    assert len({r.external_key for r in records}) == 2


def test_a_page_address_without_the_scheme_is_completed_and_other_text_in_that_column_is_ignored():
    body = workbook(
        ["在宅医療講演会", 46385, "12/29", "市役所", None, None, "www.city.tsukuba.lg.jp/kenko/1019142.html"],
        ["別の催し", 46385, "12/29", "市役所", None, None, "くわしくは広報紙"],
    )
    first, second = parse_tsukuba_monthly(body, date(2026, 12, 21))
    assert first.official_url == "https://www.city.tsukuba.lg.jp/kenko/1019142.html"
    assert second.official_url is None


def test_columns_are_found_by_their_headings_so_an_added_column_does_not_shift_the_values():
    book = openpyxl.Workbook()
    book.active.append(["つくば市イベント情報"])
    book.active.append([None, "  2026年12月8日現在"])
    book.active.append(
        ["No", "イベント等の名称", "実施日初日", "実施日", "場所", "対象", "問い合わせ先", "電話番号等", "ページURL"]
    )
    book.active.append(
        [
            1,
            "第19回つくばで第九",
            46385,
            "12/29",
            "ノバホール",
            "どなたでも",
            "つくば文化振興財団",
            "029",
            "https://example.org/d",
        ]
    )
    buffer = io.BytesIO()
    book.save(buffer)
    [record] = parse_tsukuba_monthly(buffer.getvalue(), date(2026, 12, 21))
    assert (record.name, record.venue_name, record.organizer_name) == (
        "第19回つくばで第九",
        "ノバホール",
        "つくば文化振興財団",
    )
    assert record.official_url == "https://example.org/d"


def test_the_phone_number_column_is_never_carried_into_an_event():
    body = workbook(["第19回つくばで第九", 46385, "12/29", "ノバホール", "財団", "029-856-7007", None])
    [record] = parse_tsukuba_monthly(body, date(2026, 12, 21))
    assert "029-856-7007" not in record.model_dump_json()


def test_a_row_whose_name_gains_a_cancellation_mark_is_the_same_event_with_a_new_status():
    def read(name: str):
        row = [name, 46385, "12/29\n15:00", "ノバホール", None, None, None]
        [record] = parse_tsukuba_monthly(workbook(row), date(2026, 12, 21))
        return record

    before = read("第19回つくばで第九")
    for name, status in [
        ("【中止】第19回つくばで第九", "cancelled"),
        ("第19回つくばで第九（延期）", "postponed"),
    ]:
        after = read(name)
        assert (after.event_status, after.external_key) == (status, before.external_key)
        assert after.occurrences == before.occurrences
    assert before.event_status == "unknown"


def test_a_cancelled_row_beside_the_row_that_replaces_it_on_the_same_day_stays_a_separate_event():
    body = workbook(
        ["【中止】コンサート", 46385, "12/29\n15:00", "ノバホール", None, None, None],
        ["コンサート", 46385, "12/29\n18:00", "カピオホール", None, None, None],
    )
    records = parse_tsukuba_monthly(body, date(2026, 12, 21))
    assert [record.event_status for record in records] == ["cancelled", "unknown"]
    assert len({record.external_key for record in records}) == 2


def test_a_moved_row_with_a_new_first_day_is_another_event_as_any_row_whose_first_day_changes_is():
    before, after = (
        parse_tsukuba_monthly(workbook([name, None, day, None, None, None, None]), date(2026, 12, 21))[0]
        for name, day in [("第九", "12/29"), ("【延期】第九", "1/30")]
    )
    assert before.external_key != after.external_key
