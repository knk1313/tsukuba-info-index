import json
import re
from datetime import UTC, date, datetime, timedelta
from urllib.parse import urlsplit

import pytest

from tests.test_tsukuba_facilities import GYM, POOL, workbook
from tsukuba_pipeline.adapters.base import ExtractContext
from tsukuba_pipeline.adapters.moriya_facilities import MORIYA_FACILITIES, SPORTS_URL
from tsukuba_pipeline.adapters.sports_hours import DATA_FILE, parse_sports_hours, with_checked_hours
from tsukuba_pipeline.adapters.tsukuba_facilities import TSUKUBA_FACILITIES
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.records import PlaceRecord

CONTEXT = ExtractContext(today=date(2026, 12, 27))
CHECKED_AT = datetime(2026, 12, 27, 8, 35, tzinfo=UTC)


def entry(**overrides) -> dict:
    data = {
        "key": "gymnasium:テスト体育館",
        "checked_at": "2026-12-27T17:35:00+09:00",
        "hours_text": "9:00〜22:00",
        "official_url": "https://www.city.tsukuba.lg.jp/a.html",
        "evidence": {"hours_text": "午前9時から午後10時まで"},
    }
    data.update(overrides)
    return data


def body(*entries: dict) -> bytes:
    return json.dumps({"tsukuba": list(entries)}, ensure_ascii=False).encode()


def place(**overrides) -> PlaceRecord:
    data = dict(kind="facility", external_key="gymnasium:テスト体育館", source_url="https://a.jp/", name="体育館")
    return PlaceRecord(**{**data, **overrides})


def tsukuba(file: str, *rows) -> list[PlaceRecord]:
    url = f"https://www.city.tsukuba.lg.jp/material/files/group/41/{file}"
    document = FetchResult(url=url, status=200, content_type="x", body=workbook(*rows))
    return list(TSUKUBA_FACILITIES.extract(document, CONTEXT))


def test_a_gymnasium_of_the_spreadsheet_gets_the_hours_and_closed_days_read_on_its_official_page():
    [record] = tsukuba("gymnasium.xlsx", GYM, [None, "大穂体育館", "つくば市筑穂1-10-4", "アリーナ", "", "", ""])
    assert record.hours_text == "9:00〜22:00"
    assert record.closed_days_text == "第1・第3月曜日（祝日の場合はその翌日）、年末年始（12月28日〜1月4日）"
    assert record.official_url.endswith("/18623.html")
    assert (record.summary, record.address) == ("アリーナ", "茨城県つくば市筑穂1-10-4")


def test_the_time_of_day_a_pool_is_open_replaces_the_bare_months_of_the_spreadsheet():
    [record] = tsukuba(
        "swimmingpoolnew.xlsx", POOL, [None, "二の宮公園", "つくば市二の宮1-15", "25m", "7・8月", "", ""]
    )
    assert record.hours_text == "7月1日〜8月31日 9:30〜11:30、13:00〜15:00、15:30〜17:30"


def test_a_place_whose_page_gives_no_hours_keeps_what_the_spreadsheet_says_and_only_gets_the_link():
    [record] = tsukuba("swimmingpoolnew.xlsx", POOL, [None, "洞峰公園", "つくば市二の宮2-20", "屋内", "通年", "", ""])
    assert (record.hours_text, record.closed_days_text) == ("通年", None)
    assert record.official_url.endswith("/1002827.html")


def test_a_place_that_was_not_checked_is_left_as_the_spreadsheet_has_it():
    row = [None, "あたらしい体育館", "つくば市1-1", "アリーナ", "窓口", None, None]
    [record] = tsukuba("gymnasium.xlsx", GYM, row)
    assert (record.hours_text, record.official_url, record.verified_at) == (None, None, None)


def test_a_ball_field_in_moriya_gets_its_hours_and_keeps_its_fee():
    header = ["№", "施設名", "郵便番号", "住所", "電話", "備考"]
    sheet = workbook(header, [1, "北守谷野球場", "302-0105", "薬師台六丁目", "0297", "1面2時間540円"])
    document = FetchResult(url=SPORTS_URL, status=200, content_type="x", body=sheet)
    [record] = MORIYA_FACILITIES.extract(document, CONTEXT)
    assert record.hours_text == "4〜10月 8:00〜18:00、11〜3月 8:00〜16:00"
    assert record.fee_text == "1面2時間540円"


def test_october_at_the_tennis_courts_of_moriya_is_left_to_the_city_because_its_two_pages_disagree():
    hours = parse_sports_hours(DATA_FILE.read_bytes())["moriya"]
    for key in ("sports:松ケ丘公園テニスコート", "sports:立沢公園テニスコート"):
        assert "10月は市に確認" in hours[key].hours_text


def test_the_verified_time_is_when_the_page_was_read_and_not_when_the_spreadsheet_was_taken_in():
    checked = parse_sports_hours(body(entry()))["tsukuba"]
    [record] = with_checked_hours([place()], checked)
    assert record.verified_at == CHECKED_AT


def test_hours_of_another_city_are_not_used_for_a_place_with_the_same_key():
    assert set(parse_sports_hours(DATA_FILE.read_bytes())) == {"tsukuba", "moriya"}
    assert parse_sports_hours(body(entry())).get("moriya") is None


@pytest.mark.parametrize("missing", ["key", "checked_at", "official_url"])
def test_refuses_an_entry_that_cannot_be_traced(missing):
    data = entry()
    del data[missing]
    with pytest.raises(ValueError):
        parse_sports_hours(body(data))


@pytest.mark.parametrize("field", ["hours_text", "closed_days_text"])
def test_refuses_hours_or_closed_days_without_the_words_of_the_official_page(field):
    with pytest.raises(ValueError):
        parse_sports_hours(body(entry(**{field: "9:00〜17:00", "evidence": {}})))


def test_refuses_a_misspelled_field_a_repeated_key_and_a_checked_time_in_the_future():
    tomorrow = (datetime.now(UTC) + timedelta(days=1)).isoformat()
    for entries in ([entry(hour_text="9:00")], [entry(), entry()], [entry(checked_at=tomorrow)]):
        with pytest.raises(ValueError):
            parse_sports_hours(body(*entries))


def test_every_entry_points_to_its_city_and_names_a_place_the_way_the_spreadsheets_do():
    hosts = {"tsukuba": "www.city.tsukuba.lg.jp", "moriya": "www.city.moriya.ibaraki.jp"}
    prefixes = {"tsukuba": r"(gymnasium|tennis|ground|pool):\S+", "moriya": r"sports:\S+"}
    for city, checked in parse_sports_hours(DATA_FILE.read_bytes()).items():
        for key, facts in checked.items():
            assert re.fullmatch(prefixes[city], key)
            assert urlsplit(facts.official_url).hostname == hosts[city]
