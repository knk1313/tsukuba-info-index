import json
from datetime import date

import pytest

from tsukuba_pipeline.adapters.events import parse_moriya_events, parse_tsukuba_calendar
from tsukuba_pipeline.dedupe import is_duplicate_candidate
from tsukuba_pipeline.event_status import status_in_title, without_status

TODAY = date(2026, 12, 28)


@pytest.mark.parametrize(
    "mark", ["【{}】", "［{}］", "（{}）", "({})", "【開催{}】", "【{}のお知らせ】", "（本イベントは{}しました。）"]
)
@pytest.mark.parametrize(("word", "status"), [("中止", "cancelled"), ("延期", "postponed")])
def test_a_bracketed_mark_before_or_after_the_name_says_that_the_event_is_off_or_moved(mark, word, status):
    assert status_in_title(f"{mark.format(word)}冬まつり") == status
    assert status_in_title(f"冬まつり{mark.format(word)}") == status


@pytest.mark.parametrize(
    ("title", "status"),
    [
        ("※中止 冬まつり", "cancelled"),
        ("冬まつり ※中止", "cancelled"),
        ("冬まつり ※中止しました。", "cancelled"),
        ("冬まつり※延期", "postponed"),
        ("【中止】第3回 健康教室 午後の部", "cancelled"),
        ("第19回つくばで第九（延期）", "postponed"),
    ],
)
def test_a_note_says_it_too_and_a_mark_at_the_very_start_is_about_the_whole_name_that_follows(title, status):
    assert status_in_title(title) == status


@pytest.mark.parametrize(
    "title",
    [
        "冬まつり",
        "冬まつり（雨天中止）",
        "冬まつり【荒天時中止】",
        "冬まつり ※雨天中止",
        "冬まつり（中止の場合は当日の朝にお知らせします）",
        "冬まつり ※中止の場合あり",
        "冬まつり（小雨決行・荒天中止）",
        "冬まつり 雨天の場合（中止）",
        "雨天の場合（中止）",
        "【中止】雨天の場合 冬まつり",
        "講演会「中止」の経済学",
        "お薬の中止と再開を考える講座",
        "公演中止と著作権セミナー",
        "寿命延期の科学",
        "受付終了",
        "守谷市商工まつり（終了）",
    ],
)
def test_a_condition_and_a_topic_are_not_taken_for_a_cancellation(title):
    assert status_in_title(title) is None
    assert without_status(title) == title


@pytest.mark.parametrize(
    "title",
    [
        "健康教室 第3回（中止）",
        "健康教室第3回（中止）",
        "健康教室2日目（中止）",
        "健康教室（第1回・第2回（中止）・第3回）",
        "おはなし会 1/10【中止】 1/17",
        "おはなし会1/10【中止】",
        "おはなし会1/10(日)【中止】",
        "冬まつり 午後の部（中止）",
        "冬まつり午後（中止）",
        "冬まつり第2会場（中止）",
        "冬まつり 花火（中止）",
        "冬まつり、花火（中止）",
        "冬まつり・花火（中止）",
        "冬まつり（花火）（中止）",
        "健康教室の申込受付（中止）",
        "前回（中止）の代わりの講演会",
        "前回（中止）",
        "昨年の冬まつり（中止）",
        "【中止】おはなし会（1/10のみ）",
        "冬まつり【一部中止】",
    ],
)
def test_a_mark_that_may_be_about_one_part_or_another_time_changes_nothing_because_hiding_a_live_event_is_worse(title):
    assert status_in_title(title) is None
    assert without_status(title) == title


@pytest.mark.parametrize("title", ["牛久市 冬まつり（中止）", "【子ども】冬まつり（中止）"])
def test_a_real_cancellation_is_missed_when_the_mark_is_not_first_and_the_name_before_it_is_more_than_one_word(title):
    assert status_in_title(title) is None


@pytest.mark.parametrize(
    "title",
    [
        "冬まつりは中止しました",
        "冬まつりの開催を中止します",
        "冬まつり 花火は中止します",
        "冬まつりの花火は中止しました",
        "一部のイベントは中止します",
        "教室の申込受付は中止しました",
        "参加者5人未満は中止します",
        "雨天の場合は中止します",
        "冬まつり 午後の部は中止しました",
        "冬まつりは中止しません",
    ],
)
def test_a_plain_sentence_is_never_read_because_its_words_do_not_show_whether_the_whole_event_is_off(title):
    assert status_in_title(title) is None
    assert without_status(title) == title


def test_an_event_marked_both_moved_and_off_is_off():
    assert status_in_title("【中止】【延期】冬まつり") == "cancelled"


@pytest.mark.parametrize(
    "title",
    [
        "【中止】冬まつり",
        "冬まつり（延期）",
        "【中止】 冬まつり",
        "冬まつり ※中止",
        "【中止】【延期】冬まつり",
    ],
)
def test_the_name_without_the_mark_is_the_name_the_event_had_before(title):
    assert without_status(title) == "冬まつり"


def test_a_title_that_is_nothing_but_the_mark_keeps_it_so_no_event_is_left_without_a_name():
    assert without_status("【中止】") == "【中止】"


def moriya(title: str):
    items = [{"eventtitle": title, "url": "/a.html", "opendays": ["2027/01/20"]}]
    body = f"events: {json.dumps(items, ensure_ascii=False)}".encode()
    return parse_moriya_events(body, "https://www.city.moriya.ibaraki.jp/", TODAY)


def tsukuba(title: str):
    item = {"page_no": 1, "page_name": title, "url": "https://x/a.html", "date_list": [["2027-01-20", "2027-01-20"]]}
    return parse_tsukuba_calendar(json.dumps([item]).encode(), TODAY)


@pytest.mark.parametrize("read", [moriya, tsukuba])
def test_a_calendar_event_that_gains_the_mark_is_the_same_event_with_its_dates_and_a_new_status(read):
    [before], [after] = read("冬まつり"), read("【中止】冬まつり")
    assert (before.event_status, after.event_status) == ("unknown", "cancelled")
    assert (after.external_key, after.occurrences) == (before.external_key, before.occurrences)


@pytest.mark.parametrize("read", [moriya, tsukuba])
def test_the_name_stays_as_the_city_wrote_it_because_page_titles_and_shared_images_show_no_status_badge(read):
    assert [record.name for record in read("【中止】冬まつり")] == ["【中止】冬まつり"]


def test_the_mark_does_not_hide_that_two_sources_announce_the_same_event():
    assert is_duplicate_candidate("【中止】冬まつり", "冬まつり")


@pytest.mark.parametrize(
    "title",
    [
        "【中止】→【開催】市民まつり",
        "【中止】パレード／市民まつりは開催",
        "【延期】になった講演会を開催します",
        "（中止）した講座の再募集",
        "【延期】分のチケット払い戻しについて",
        "【中止】ではありません 冬まつり",
    ],
)
def test_a_mark_at_the_start_that_the_words_after_it_take_up_or_take_back_is_left_as_it_is(title):
    assert status_in_title(title) is None
    assert without_status(title) == title


@pytest.mark.parametrize("name", ["おはなし会", "にこにこ広場", "しめ縄づくり", "分館まつり"])
def test_a_name_that_starts_in_hiragana_after_the_mark_is_still_cancelled(name):
    assert status_in_title(f"【中止】{name}") == "cancelled"
