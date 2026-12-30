import json
from datetime import date, time, timedelta

import pytest

from tsukuba_pipeline.adapters.events import (
    parse_japanese_time,
    parse_moriya_events,
    parse_time_range,
    parse_tsukuba_calendar,
    stated_slots,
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


def moriya_sessions(*opendays: str, **fields) -> list[tuple]:
    item = {"eventtitle": "催し", "url": "/c.html", "opendays": list(opendays)} | fields
    [record] = parse_moriya_events(moriya_js([item]), "https://www.city.moriya.ibaraki.jp/", TODAY)
    return [(o.starts_on.day, o.start_time, o.end_time) for o in record.occurrences]


MORNING_AND_AFTERNOON = ["午前10時00分から午前11時30分まで", "午後1時30分から午後3時00分まで"]


def test_moriya_two_separate_times_on_the_only_day_are_two_sessions_of_that_day_in_the_order_they_start():
    sessions = [(20, time(10, 0), time(11, 30)), (20, time(13, 30), time(15, 0))]
    assert moriya_sessions("2026/12/20", times=MORNING_AND_AFTERNOON, time_texts="各回90分程度") == sessions
    assert moriya_sessions("2026/12/20", times=MORNING_AND_AFTERNOON[::-1]) == sessions


def test_moriya_several_times_for_several_days_stay_empty_because_each_day_may_have_its_own_time():
    assert moriya_sessions("2026/12/20", "2026/12/21", times=MORNING_AND_AFTERNOON) == [
        (20, None, None),
        (21, None, None),
    ]
    assert moriya_sessions("2026/12/01", "2026/12/21", times=MORNING_AND_AFTERNOON) == [(21, None, None)]


@pytest.mark.parametrize(
    "times",
    [
        ["午前10時00分から正午まで", "午前11時00分から午後3時00分まで"],
        ["午前10時00分から正午まで", "随時"],
        ["午前10時00分から正午まで", "午前10時00分から正午まで"],
    ],
)
def test_moriya_several_times_that_overlap_or_cannot_all_be_read_stay_empty(times):
    assert moriya_sessions("2026/12/20", times=times) == [(20, None, None)]


@pytest.mark.parametrize(
    ("text", "start", "end"),
    [
        ("午前10時15分　から　11時45分　まで", time(10, 15), time(11, 45)),
        ("各回　午後2時から午後4時まで", time(14, 0), time(16, 0)),
        ("午前11時～正午", time(11, 0), time(12, 0)),
        ("午後2時開演", time(14, 0), None),
        ("各日午後6時　試合開始", time(18, 0), None),
        ("開場：午後1時30分\n開演：午後2時", time(14, 0), None),
        ("開演：午後1時30分（注記）開場は30分前", time(13, 30), None),
        ("（受付時間）10時00分～（開始時間）10時15分～", time(10, 15), None),
        ("（受付時間）午後1時～（開始時間）午後1時30分～", time(13, 30), None),
        ("10時15分から11時45分まで", time(10, 15), time(11, 45)),
        ("9時から正午まで", time(9, 0), time(12, 0)),
        ("10時から午後3時まで", time(10, 0), time(15, 0)),
        ("13時30分～15時", time(13, 30), time(15, 0)),
    ],
)
def test_moriya_a_time_written_as_free_text_is_used_when_it_can_be_read_in_one_way(text, start, end):
    assert moriya_sessions("2026/12/20", "2026/12/21", time_texts=text) == [(20, start, end), (21, start, end)]


def test_moriya_numbered_times_in_free_text_are_sessions_only_when_there_is_one_day():
    text = "第1回　午前10時～午前11時\n第2回　午後2時～午後3時"
    assert moriya_sessions("2026/12/20", time_texts=text) == [
        (20, time(10, 0), time(11, 0)),
        (20, time(14, 0), time(15, 0)),
    ]
    assert moriya_sessions("2026/12/20", "2026/12/21", time_texts=text) == [(20, None, None), (21, None, None)]


@pytest.mark.parametrize(
    "text",
    [
        "第1部：午前10時から正午まで\n第2部：午後1時から午後3時まで",
        "第1部　10時30分～11時30分　第2部　13時30分～15時",
        "第1部：午前10時から正午まで",
    ],
)
def test_numbered_parts_in_a_citys_own_words_are_not_sessions_because_a_talk_and_a_social_may_be_one_event(text):
    assert moriya_sessions("2026/12/20", time_texts=text) == [(20, None, None)]
    assert stated_slots(text, one_day=True) == []


@pytest.mark.parametrize(
    "text",
    [
        "（受付時間）10時00分～",
        "（受付時間）10時00分～（開始時間）2時15分～",
        "（受付時間）2時00分～（開始時間）14時15分～",
        "（受付時間）10時30分～（開始時間）10時15分～",
        "（開始時間）10時15分～（受付時間）10時00分～",
        "（受付時間）10時00分～（申込締切）10時15分～",
        "受付：（開始時間）10時00分～（終了時間）10時15分～",
        "（受付時間）10時00分～（開始時間）10時15分～（注記）2回目は13時から",
        "受付：午前9時から午前9時30分　競技説明：午前9時40分から",
        "受付開始　午前10時15分から",
        "午前10時受付開始",
        "午後1時30分　開場",
        "午前9時　集合",
        "午後2時頃から午後4時頃まで",
        "尺八クラブ：午前9時30分から午前10時30分お筝クラブ：午前10時40分から午前11時40分",
        "令和8年12月20日（日曜）：午前9時30分から午後9時まで",
        "各店舗の営業時間に準じます。",
        "午前11時から2時まで",
        "2時から4時まで",
        "8時から10時まで",
        "10時から4時まで",
        "10時から8時30分まで",
        "10時まで",
        "受付10時から12時まで",
    ],
)
def test_moriya_a_free_text_that_gives_a_reception_time_or_has_more_than_one_reading_leaves_the_time_empty(text):
    assert moriya_sessions("2026/12/20", time_texts=text) == [(20, None, None)]


CLUBS = "尺八クラブ：午前9時30分から午前10時30分お筝クラブ：午前10時40分から午前11時40分"
BOTH = "（注記）両方の体験も可"
CLUB_SESSIONS = [(time(9, 30), time(10, 30)), (time(10, 40), time(11, 40))]


def test_moriya_each_part_that_the_title_joins_is_a_session_of_every_day_when_the_city_says_both_can_be_joined():
    days = ("2026/12/19", "2027/01/30")
    assert moriya_sessions(*days, eventtitle="尺八クラブ＆お筝クラブ", time_texts=CLUBS + BOTH) == [
        (day, start, end) for day in (19, 30) for start, end in CLUB_SESSIONS
    ]


def test_moriya_parts_without_that_note_are_sessions_only_when_there_is_one_day_because_each_may_have_its_own_day():
    title = "尺八クラブ＆お筝クラブ"
    assert moriya_sessions("2026/12/20", eventtitle=title, time_texts=CLUBS) == [
        (20, start, end) for start, end in CLUB_SESSIONS
    ]
    assert moriya_sessions("2026/12/20", "2026/12/21", eventtitle=title, time_texts=CLUBS) == [
        (20, None, None),
        (21, None, None),
    ]


@pytest.mark.parametrize(
    ("title", "text"),
    [
        ("邦楽の体験", CLUBS + BOTH),
        ("尺八クラブ", CLUBS + BOTH),
        ("お筝クラブ＆尺八クラブ", CLUBS + BOTH),
        ("尺八クラブ＆お筝クラブ＆太鼓クラブ", CLUBS + BOTH),
        ("尺八クラブ＆お筝クラブ", CLUBS + "（注記）2月は尺八クラブのみ"),
        ("尺八クラブ＆お筝クラブ", CLUBS + BOTH + "（注記）受付は15分前"),
        ("受付＆体験", "受付：午前9時から午前9時30分　体験：午前9時40分から午前10時30分" + BOTH),
        ("尺八クラブ＆お筝クラブ", CLUBS.replace("10時40分", "10時20分") + BOTH),
        ("尺八クラブ", "尺八クラブ：午前9時30分から午前10時30分"),
    ],
)
def test_moriya_named_times_stay_empty_unless_the_names_are_exactly_the_title_and_the_times_follow_each_other(
    title, text
):
    assert moriya_sessions("2026/12/20", eventtitle=title, time_texts=text) == [(20, None, None)]


RECEPTION = "受付：午前11時から12時15分まで"


@pytest.mark.parametrize(
    ("text", "end"),
    [
        (f"オープニング：午後12時50分から\n式典：午後1時から午後2時30分まで\n{RECEPTION}", time(14, 30)),
        (f"{RECEPTION}　式典：午後1時～午後2時30分", time(14, 30)),
        (f"{RECEPTION}　開場：午後0時30分　式典：午後1時から", None),
        (f"式典：午後1時{RECEPTION}（注記）12時15分以降は混み合い、式典開始に遅れることがあります。", None),
        ("式典：午後1時から午後2時30分まで（注記）予定の人数を超えたら締め切ります。", time(14, 30)),
    ],
)
def test_moriya_a_ceremony_listed_beside_its_reception_and_opening_starts_at_the_ceremony(text, end):
    assert moriya_sessions("2027/01/10", time_texts=text) == [(10, time(13, 0), end)]


@pytest.mark.parametrize(
    "text",
    [
        f"オープニング：午後12時50分から式典：午後1時から午後2時30分まで（注記）終了時刻は予定{RECEPTION}",
        f"式典：午後1時から午後2時30分まで　{RECEPTION}（注記）終了時刻は予定",
    ],
)
def test_moriya_an_end_of_the_ceremony_that_the_city_calls_provisional_is_left_out_and_the_start_stays(text):
    assert moriya_sessions("2027/01/10", time_texts=text) == [(10, time(13, 0), None)]


@pytest.mark.parametrize(
    "text",
    [
        f"式典：午前10時から　式典：午後1時から　{RECEPTION}",
        f"午前の部　式典：午前10時から　{RECEPTION}",
        f"式典：午後1時頃から　{RECEPTION}",
        f"式典：午後1時から（注記）市外の方は午後3時から　{RECEPTION}",
        f"式典：午後1時から（注記）市外の方は15:00から　{RECEPTION}",
        f"式典：午後1時から　{RECEPTION}（注記）式典は午後2時に変更しました。",
        "式典：午後1時から　受付：随時",
        f"式典：午後1時から　受付：随時　{RECEPTION}",
        f"式典：午後1時から　交流会：午後3時から　{RECEPTION}",
        f"オープニング：午後12時50分から　{RECEPTION}",
        "式典：1時から2時30分まで　受付：午前11時から",
        "式典：午後1時から　受付：午前11時から（注記）受付：市外の方は随時",
    ],
)
def test_moriya_a_ceremony_time_stays_empty_when_another_part_or_note_leaves_its_start_in_doubt(text):
    assert moriya_sessions("2027/01/10", time_texts=text) == [(10, None, None)]


def test_moriya_a_ceremony_time_on_an_event_of_several_days_stays_empty_because_the_day_of_the_ceremony_is_not_known():
    text = f"式典：午後1時から　{RECEPTION}"
    assert moriya_sessions("2027/01/10", "2027/01/11", time_texts=text) == [(10, None, None), (11, None, None)]


def test_moriya_notes_beside_the_time_the_city_registered_never_replace_it():
    for note in ("受付：午前9時30分から", "午後1時30分　開場", "（注記）正午から午後1時を除く", None):
        times = ["午前10時00分から午後3時00分まで"]
        assert moriya_sessions("2026/12/20", times=times, time_texts=note) == [(20, time(10, 0), time(15, 0))]


def test_moriya_a_period_of_several_days_carries_no_time_because_its_first_and_last_day_often_differ():
    period = [{"from": "2026/12/20", "to": "2026/12/22", "term": 3}]
    note = "（注記）初日は午前11時から、最終日は午後3時まで"
    days = {"opendays": [], "kikandays": period, "times": ["午前9時00分から午後5時00分まで"], "time_texts": note}
    assert moriya_sessions(**days) == [(20, None, None)]


def moriya_venue(place: str) -> tuple[str | None, str | None, str | None]:
    event = {"eventtitle": "式典", "url": "/a.html", "opendays": ["2026/12/20"], "place2": place}
    [record] = parse_moriya_events(moriya_js([event]), "https://www.city.moriya.ibaraki.jp/", TODAY)
    return record.venue_name, record.address, record.city_slug


@pytest.mark.parametrize(
    ("place", "venue", "address", "city"),
    [
        (
            "常総運動公園総合体育館住所：守谷市野木崎4700番地",
            "常総運動公園総合体育館",
            "守谷市野木崎4700番地",
            "moriya",
        ),
        (
            "守谷市文化会館 保健室\n住所: 守谷市久保ケ丘一丁目19番地2",
            "守谷市文化会館 保健室",
            "守谷市久保ケ丘一丁目19番地2",
            "moriya",
        ),
        ("取手市民会館 大ホール住所：茨城県取手市東1-1-5", "取手市民会館 大ホール", "茨城県取手市東1-1-5", "toride"),
    ],
)
def test_moriya_an_address_the_city_labels_after_the_venue_becomes_the_address_and_leaves_the_name_alone(
    place, venue, address, city
):
    assert moriya_venue(place) == (venue, address, city)


@pytest.mark.parametrize(
    "place",
    [
        "住所：守谷市野木崎4700番地",
        "大会議室 申込先住所：守谷市大柏950番地の1",
        "大会議室 申込先 住所：守谷市大柏950番地の1",
        "もりりん中央 主催者住所：取手市寺田5139",
        "市民ギャラリー住所：未定",
        "体育館（住所：守谷市野木崎4700番地）",
        "体育館、住所：守谷市野木崎4700番地",
        "体育館住所：守谷市野木崎4700番地電話：0297-00-0000",
        "体育館住所：守谷市野木崎4700番地駐車場あり",
        "第1会場住所：守谷市本町1番地第2会場住所：守谷市本町2番地",
        "もりりん中央ホール住所：守谷市百合ケ丘二丁目2540番地の1（注記）駐車場に限りがあります",
        "第1会場住所：守谷市本町1番地 第2会場住所：守谷市本町2番地",
    ],
)
def test_moriya_a_venue_whose_labelled_address_cannot_be_told_apart_with_certainty_stays_word_for_word(place):
    assert moriya_venue(place)[:2] == (place, None)


@pytest.mark.parametrize(
    ("place", "venue", "address"),
    [
        ("保健センター（守谷市本町631番地の1）", "保健センター", "守谷市本町631番地の1"),
        ("守谷市商工会(守谷市本町19)", "守谷市商工会", "守谷市本町19"),
        (
            "国際交流研修センター（ログハウス） （守谷市緑2-1-1）",
            "国際交流研修センター（ログハウス）",
            "守谷市緑2-1-1",
        ),
        ("きぬ総合公園（常総市内守谷町3-1）", "きぬ総合公園", "常総市内守谷町3-1"),
    ],
)
def test_moriya_brackets_that_end_the_place_and_hold_only_an_address_become_the_address(place, venue, address):
    assert moriya_venue(place)[:2] == (venue, address)


def test_moriya_a_room_on_a_numbered_floor_written_after_the_bracketed_address_stays_in_the_venue_name():
    place = "もりりん中央（守谷市百合ケ丘二丁目2540番地の1）2階 集会室"
    assert moriya_venue(place) == ("もりりん中央 2階 集会室", "守谷市百合ケ丘二丁目2540番地の1", "moriya")


@pytest.mark.parametrize(
    "place",
    [
        "いきいきプラザ・げんき館 2階（守谷市大柏954番地3 守谷市役所敷地内）",
        "愛宕公民館（愛宕神社：守谷市本町4329内）",
        "保健センター（守谷市本町631番地の1）駐車場あり",
        "保健センター（守谷市本町631番地の1）2階 申込先：健幸福祉部",
        "第1会場（守谷市本町1番地）第2会場（守谷市本町2番地）",
        "守谷市役所、保健センター（守谷市本町631番地の1）",
        "守谷市役所または保健センター（守谷市本町631番地の1）",
        "守谷市役所 大会議室 申込先（守谷市大柏950番地の1）",
        "もりりん中央 主催者（取手市寺田5139）",
        "もりりん中央（主催：取手市寺田5139）",
        "もりりん中央 主催 取手市商工会（取手市寺田5139）",
        "もりりん中央 雨天時は取手市民会館（取手市東1-1-5）",
        "もりりん中央 問い合わせ 健幸福祉部（つくばみらい市福田195）",
        "もりりん中央 集合場所（守谷市本町19）",
        "もりりん中央 駐車場（守谷市本町19）",
        "もりりん中央と保健センター（守谷市本町631番地の1）",
        "もりりん中央ほか（守谷市本町631番地の1）",
        "①もりりん中央 ②保健センター（守谷市本町631番地の1）",
        "もりりん中央（守谷市在住者100）",
        "もりりん中央（守谷市民会館1号）",
        "（守谷市本町631番地の1）",
        "もりりん中央（中央公民館）",
        "守谷市本町358番地浄土宗 八幡山 清浄院 雲天寺本堂",
    ],
)
def test_moriya_brackets_that_may_hold_more_than_the_address_of_the_one_venue_stay_word_for_word(place):
    assert moriya_venue(place)[:2] == (place, None)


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
