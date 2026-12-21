import io
from datetime import date, time

import openpyxl

from tsukuba_pipeline.adapters.tsukuba_monthly import (
    INDEX_URL,
    TSUKUBA_MONTHLY,
    event_days,
    latest_pages,
    parse_tsukuba_monthly,
    spreadsheet_url,
    year_index_url,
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


def test_a_time_is_kept_only_when_the_cell_gives_exactly_one_so_no_time_is_guessed_for_days_that_differ():
    assert event_days("12/8\n18:30", AS_OF)[1:] == (time(18, 30), None)
    assert event_days("12/13\n14:00ｰ16:00", AS_OF)[1:] == (time(14, 0), time(16, 0))
    assert event_days("12/18,24\n10:30-10:50,\n11:00-11:20", AS_OF)[1:] == (None, None)
    assert event_days("12/11-20\n平日15:00-22:00,\n土日11:00-22:00", AS_OF)[1:] == (None, None)
    assert event_days("11/28-2/26", AS_OF)[1:] == (None, None)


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


def test_the_newest_year_and_its_pages_newest_first_are_found_from_the_index_pages():
    assert year_index_url(TOP) == "https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R8/index.html"
    assert latest_pages(YEAR) == [
        "https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R8/30280.html",
        "https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R8/30145.html",
        "https://www.city.tsukuba.lg.jp/mayor/kishakaiken/R8/29869.html",
    ]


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
    [document] = TSUKUBA_MONTHLY.fetch(fetcher)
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
