import json
import re
from datetime import date
from pathlib import Path

import pytest

from tsukuba_pipeline.adapters.events import parse_moriya_events
from tsukuba_pipeline.municipalities import CHECKED_VENUES, CITIES, held_in

SEED = Path(__file__).parents[2] / "supabase" / "seed.sql"
CHECKED_ADDRESSES = {"霞ケ浦文化体育会館": "茨城県土浦市大岩田1051"}


def test_the_covered_municipalities_are_the_rows_the_database_starts_with():
    cities = SEED.read_text(encoding="utf-8").split("insert into public.cities")[1].split(";")[0]
    assert dict(re.findall(r"\('(\w+)', '([^']+)'", cities)) == CITIES


@pytest.mark.parametrize(
    ("address", "venue", "expected"),
    [
        ("茨城県龍ケ崎市3710番地", "龍ケ崎市役所附属棟1階・会議室", "ryugasaki"),
        ("茨城県龍ケ崎市松ケ丘4-3-4", "ガーデン＆邸宅ウェディング「アルシェ」", "ryugasaki"),
        ("土浦市真鍋5－17－26", "茨城県土浦合同庁舎　本庁舎3階　第1会議室", "tsuchiura"),
        (None, "取手市民会館 大ホール取手市東1-1-5", "toride"),
        ("〒300-2355 茨城県つくばみらい市谷井田", None, "tsukubamirai"),
        ("茨城県 つくば市 竹園1-10-1", None, "tsukuba"),
    ],
)
def test_an_event_belongs_to_the_one_covered_municipality_its_address_or_venue_names(address, venue, expected):
    assert held_in("ami", address, venue) == (expected, [])


@pytest.mark.parametrize("written", ["龍ケ崎市", "龍ヶ崎市", "竜ケ崎市", "竜ヶ崎市", "龍が崎市", "龍ｹ崎市"])
def test_every_spelling_of_ryugasaki_is_the_same_city(written):
    assert held_in("ami", f"茨城県{written}3710番地", None) == ("ryugasaki", [])


@pytest.mark.parametrize(
    ("source", "venue"),
    [
        ("ami", None),
        ("ami", "本郷ふれあいセンター 多目的ホール"),
        ("ami", "土浦日大高等学校"),
        ("ami", "茨城県土浦合同庁舎"),
        ("tsuchiura", "つくばカピオ"),
        ("tsuchiura", "つくばセンター広場"),
        ("tsuchiura", "牛久シャトー"),
        ("moriya", "常総運動公園総合体育館"),
        ("moriya", "竜ケ崎法人会 会議室"),
    ],
)
def test_a_place_name_without_the_word_for_city_or_town_proves_nothing_so_the_city_of_the_source_stays(source, venue):
    assert held_in(source, None, venue) == (source, [])


@pytest.mark.parametrize(
    "written",
    [
        "霞ヶ浦文化体育会館",
        "霞ケ浦文化体育会館",
        "霞が浦文化体育会館",
        "霞ｹ浦文化体育会館",
        "茨城県立霞ヶ浦文化体育会館 メインアリーナ",
    ],
)
def test_a_venue_whose_address_was_checked_puts_the_event_in_its_city_though_its_name_carries_no_city(written):
    assert held_in("ami", None, written) == ("tsuchiura", [])


def test_every_checked_venue_has_its_official_address_written_here_and_nothing_else_is_listed():
    assert CHECKED_ADDRESSES.keys() == CHECKED_VENUES.keys()


@pytest.mark.parametrize("venue", CHECKED_VENUES)
def test_the_city_in_the_table_is_the_one_its_address_gives_whichever_city_the_source_is_in(venue):
    for source in CITIES:
        assert held_in(source, CHECKED_ADDRESSES[venue], None) == (CHECKED_VENUES[venue], [])
        assert held_in(source, None, venue) == (CHECKED_VENUES[venue], [])
        assert held_in(source, CHECKED_ADDRESSES[venue], venue) == (CHECKED_VENUES[venue], [])


def test_the_address_and_the_name_of_the_hall_the_ami_leaflet_gives_agree_on_tsuchiura():
    assert held_in("ami", "茨城県土浦市大岩田1051", "霞ヶ浦文化体育会館") == ("tsuchiura", [])


def test_a_checked_venue_that_stands_beside_another_municipality_does_not_decide_between_the_two():
    assert held_in("ami", None, "霞ヶ浦文化体育会館、阿見町民体育館") == ("ami", [])
    assert held_in("ami", "阿見町中央1-1-1", "霞ヶ浦文化体育会館") == ("ami", [])


def test_a_checked_venue_named_only_for_rain_or_as_the_place_to_ask_does_not_move_the_event():
    assert held_in("ami", None, "雨天時：霞ヶ浦文化体育会館") == ("ami", [])
    assert held_in("ami", None, "総合運動公園（申込先：霞ヶ浦文化体育会館）") == ("ami", [])


def test_only_checked_venues_are_looked_up_so_a_park_beside_one_still_proves_nothing():
    assert held_in("ami", None, "霞ヶ浦総合公園") == ("ami", [])


@pytest.mark.parametrize(
    "venue",
    [
        "土浦市場",
        "土浦市から車で10分の農園",
        "農村広場（土浦市・牛久市共催）",
        "ホール（つくば市主催）",
        "龍ケ崎市駅から徒歩5分",
    ],
)
def test_a_market_a_station_a_host_or_a_starting_point_that_carries_a_city_name_is_not_where_the_event_is_held(venue):
    assert held_in("ami", None, venue) == ("ami", [])


@pytest.mark.parametrize(
    "venue",
    [
        "中央公民館（協力：取手市）",
        "主催：土浦市　会場：中央公民館",
        "土浦市、守谷市共催 中央公民館",
        "中央公民館 主催 土浦市",
        "中央公民館 後援・取手市",
        "中央公民館（申込先：取手市役所）",
        "中央公民館 問い合わせ 取手市役所",
    ],
)
def test_a_city_written_beside_a_word_for_the_people_who_run_the_event_does_not_say_where_it_is_held(venue):
    assert held_in("ami", None, venue) == ("ami", [])
    assert held_in("ami", venue, None) == ("ami", [])


def test_a_host_in_brackets_does_not_hide_the_venue_before_it_but_a_host_outside_them_leaves_the_text_unread():
    assert held_in("ami", None, "取手市民会館（主催：土浦市）") == ("toride", [])
    assert held_in("ami", None, "主催：土浦市　会場：取手市民会館") == ("ami", [])


@pytest.mark.parametrize(
    "venue",
    [
        "牛久市産ワインの会 もりりん中央",
        "牛久市民限定 もりりん中央",
        "土浦市長杯 総合体育館",
        "土浦市在住の方 中央公民館",
    ],
)
def test_a_city_name_in_a_venue_counts_only_when_a_building_or_a_house_number_follows_in_the_same_word(venue):
    assert held_in("moriya", None, venue) == ("moriya", [])


@pytest.mark.parametrize(
    "venue", ["中央公民館（土浦市）", "土浦市", "土浦市産業文化ホール", "土浦市 大和町1-1", "土浦市大和町1-1"]
)
def test_a_city_name_that_stands_alone_or_starts_the_name_of_a_building_or_an_address_says_where_the_event_is(venue):
    assert held_in("ami", None, venue) == ("tsuchiura", [])


def test_a_building_of_a_city_under_a_name_without_a_known_word_is_missed_and_stays_with_the_source():
    assert held_in("ami", None, "土浦市りんりんポート") == ("ami", [])


@pytest.mark.parametrize(
    ("address", "venue"),
    [
        ("土浦市真鍋5-17-26", "阿見町役場"),
        ("阿見町中央1-1-1", "牛久市中央生涯学習センター"),
        (None, "(1)土浦市民会館 (2)牛久市役所"),
    ],
)
def test_the_city_of_the_source_stays_when_the_address_and_the_venue_name_more_than_one_municipality(address, venue):
    assert held_in("ami", address, venue) == ("ami", [])


@pytest.mark.parametrize(
    ("address", "venue", "outside"),
    [
        ("茨城県稲敷市江戸崎甲3277-1", None, "稲敷市"),
        (None, "水戸市民会館", "水戸市"),
        ("茨城県稲敷郡美浦村受領1515", None, "美浦村"),
        ("稲敷郡河内町長竿", "土浦市民会館", "河内町"),
    ],
)
def test_an_event_outside_the_covered_municipalities_keeps_the_city_of_the_source_and_is_flagged(
    address, venue, outside
):
    assert held_in("ami", address, venue) == ("ami", [f"outside_covered_cities:{outside}"])


def test_a_town_block_that_shares_its_name_with_an_outside_town_is_not_flagged():
    assert held_in("tsuchiura", "土浦市西茨城町1-2", "東境町集会所") == ("tsuchiura", [])


def test_a_place_outside_the_prefecture_is_neither_moved_nor_flagged():
    assert held_in("moriya", None, "明治神宮野球場（東京都新宿区霞ケ丘町3-1）") == ("moriya", [])


def test_an_event_of_the_moriya_calendar_held_in_another_city_belongs_to_that_city():
    item = {"eventtitle": "定期演奏会", "url": "/a.html", "opendays": ["2027/01/20"]}
    items = [
        item | {"place2": "取手市民会館 大ホール取手市東1-1-5"},
        item | {"place2": "常総運動公園総合体育館住所：守谷市野木崎4700番地"},
        item,
    ]
    body = f"events: {json.dumps(items, ensure_ascii=False)}".encode()
    records = parse_moriya_events(body, "https://www.city.moriya.ibaraki.jp/", date(2026, 12, 28))
    assert [record.city_slug for record in records] == ["toride", "moriya", "moriya"]


@pytest.mark.parametrize(
    "venue",
    [
        "つくば駅前（土浦市 ○○店 出店）",
        "もりや学びの里（講師：取手市 医師会病院 院長）",
        "講師 つくば市立図書館長",
        "市民ホールやたべ、雨天の場合は土浦市 霞ヶ浦総合公園",
        "雨天時：土浦市立真鍋小学校体育館",
        "洞峰公園（受付 土浦市役所）",
    ],
)
def test_a_city_of_a_teacher_a_stall_a_reception_desk_or_a_rainy_day_venue_does_not_say_where_it_is_held(venue):
    assert held_in("joso", None, venue) == ("joso", [])
