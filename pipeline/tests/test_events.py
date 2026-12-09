import json
from datetime import date, time, timedelta

import pytest

from tsukuba_pipeline.adapters.events import (
    parse_japanese_time,
    parse_moriya_events,
    parse_time_range,
    parse_tsukuba_calendar,
)

TODAY = date(2026, 12, 9)


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("午後1時00分", time(13, 0)),
        ("午前10時30分", time(10, 30)),
        ("正午", time(12, 0)),
        ("午後12時00分", time(12, 0)),
        ("午後3時半", time(15, 30)),
        ("夕方", None),
    ],
)
def test_parses_japanese_clock_times(text, expected):
    assert parse_japanese_time(text) == expected


def test_parses_a_time_range_and_leaves_unparseable_text_null():
    assert parse_time_range("午後1時00分から午後3時00分まで") == (time(13, 0), time(15, 0))
    assert parse_time_range("随時") == (None, None)


def moriya_js(events: list[dict]) -> bytes:
    return (
        "var event_data = {\nevents: " + json.dumps(events, ensure_ascii=False) + ',\nholiday: ["2026/01/01"]\n};'
    ).encode()


def test_moriya_keeps_only_future_dates_and_uses_facts_only():
    body = moriya_js(
        [
            {
                "eventtitle": "冬のおはなし会",
                "url": "/library/event/1.html",
                "opendays": ["2026/11/01", "2026/12/20"],
                "times": ["午前10時00分から正午まで"],
                "place2": "中央図書館",
                "description": "本文は転載しない",
                "target": ["10"],
                "category": ["10"],
            }
        ]
    )
    [record] = parse_moriya_events(body, "https://www.city.moriya.ibaraki.jp/", TODAY)
    assert record.name == "冬のおはなし会"
    assert record.source_url == "https://www.city.moriya.ibaraki.jp/library/event/1.html"
    assert [(o.starts_on, o.start_time, o.end_time) for o in record.occurrences] == [
        (date(2026, 12, 20), time(10, 0), time(12, 0))
    ]
    assert record.venue_name == "中央図書館"
    assert record.summary is None
    assert record.audiences == []
    assert record.category_slug is None


def test_moriya_uses_periods_when_there_are_no_single_days():
    body = moriya_js(
        [
            {
                "eventtitle": "企画展",
                "url": "/a.html",
                "opendays": [],
                "kikandays": [[{"from": "2026/12/01", "to": "2027/01/31", "term": 62}]],
            }
        ]
    )
    [record] = parse_moriya_events(body, "https://www.city.moriya.ibaraki.jp/", TODAY)
    assert [(o.starts_on, o.ends_on) for o in record.occurrences] == [(date(2026, 12, 1), date(2027, 1, 31))]


def every_day(first: date, last: date) -> list[str]:
    return [(first + timedelta(days=i)).strftime("%Y/%m/%d") for i in range((last - first).days + 1)]


def test_moriya_takes_the_period_when_opendays_only_spell_out_every_day_of_it():
    body = moriya_js(
        [
            {
                "eventtitle": "1歳6か月児健康診査",
                "url": "/kosodate/kenkou/1002407.html",
                "opendays": every_day(date(2026, 4, 1), date(2027, 3, 31)),
                "kikandays": [{"from": "2026/04/01", "to": "2027/03/31", "term": 365}],
                "day_text": "開催日程は上記の表を参照",
            }
        ]
    )
    [record] = parse_moriya_events(body, "https://www.city.moriya.ibaraki.jp/", TODAY)
    assert [(o.starts_on, o.ends_on) for o in record.occurrences] == [(date(2026, 4, 1), date(2027, 3, 31))]


def test_moriya_keeps_each_period_of_an_event_held_in_several_periods():
    body = moriya_js(
        [
            {
                "eventtitle": "美術作家展",
                "url": "/c.html",
                "opendays": every_day(date(2026, 12, 12), date(2026, 12, 13))
                + every_day(date(2026, 12, 19), date(2026, 12, 20)),
                "kikandays": [
                    [
                        {"from": "2026/12/12", "to": "2026/12/13", "term": 2},
                        {"from": "2026/12/19", "to": "2026/12/20", "term": 2},
                    ]
                ],
            }
        ]
    )
    [record] = parse_moriya_events(body, "https://www.city.moriya.ibaraki.jp/", TODAY)
    assert [(o.starts_on, o.ends_on) for o in record.occurrences] == [
        (date(2026, 12, 12), date(2026, 12, 13)),
        (date(2026, 12, 19), date(2026, 12, 20)),
    ]


def test_moriya_keeps_single_days_when_opendays_pick_some_days_inside_the_period():
    body = moriya_js(
        [
            {
                "eventtitle": "教室",
                "url": "/d.html",
                "opendays": ["2026/12/12", "2026/12/26"],
                "kikandays": [{"from": "2026/12/01", "to": "2026/12/31", "term": 31}],
            }
        ]
    )
    [record] = parse_moriya_events(body, "https://www.city.moriya.ibaraki.jp/", TODAY)
    assert [(o.starts_on, o.ends_on) for o in record.occurrences] == [
        (date(2026, 12, 12), date(2026, 12, 12)),
        (date(2026, 12, 26), date(2026, 12, 26)),
    ]


def test_moriya_skips_events_that_are_entirely_past():
    body = moriya_js([{"eventtitle": "終わった催し", "url": "/b.html", "opendays": ["2026/12/08"]}])
    assert parse_moriya_events(body, "https://www.city.moriya.ibaraki.jp/", TODAY) == []


def test_moriya_does_not_guess_times_when_several_time_texts_are_given():
    body = moriya_js(
        [
            {
                "eventtitle": "二部制",
                "url": "/c.html",
                "opendays": ["2026/12/20"],
                "times": ["午前10時00分から正午まで", "午後1時00分から午後3時00分まで"],
            }
        ]
    )
    [record] = parse_moriya_events(body, "https://www.city.moriya.ibaraki.jp/", TODAY)
    assert record.occurrences[0].start_time is None


def test_tsukuba_calendar_maps_date_ranges_and_page_numbers():
    body = json.dumps(
        [
            {
                "page_no": 1,
                "page_name": "生き物フェスタ",
                "url": "https://www.city.tsukuba.lg.jp/a.html",
                "date_list": [["2026-12-19", "2026-12-19"], ["2025-01-01", "2025-01-02"]],
            },
            {
                "page_no": 2,
                "page_name": "昔の講演会",
                "url": "https://www.city.tsukuba.lg.jp/b.html",
                "date_list": [["2024-03-16", "2024-03-16"]],
            },
            {
                "page_no": 3,
                "page_name": "壊れた日付",
                "url": "https://www.city.tsukuba.lg.jp/c.html",
                "date_list": [["2026-13-40", "2026-12-20"]],
            },
        ],
        ensure_ascii=False,
    ).encode()
    records = parse_tsukuba_calendar(body, TODAY)
    assert [(r.external_key, r.name) for r in records] == [("1", "生き物フェスタ")]
    assert records[0].city_slug == "tsukuba"
    assert [(o.starts_on, o.ends_on) for o in records[0].occurrences] == [(date(2026, 12, 19), date(2026, 12, 19))]
