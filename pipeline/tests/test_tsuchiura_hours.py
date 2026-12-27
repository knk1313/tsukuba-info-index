import csv
import io
import json
import re
from datetime import UTC, date, datetime

import pytest

from tsukuba_pipeline.adapters.base import ExtractContext, PermanentExtractError
from tsukuba_pipeline.adapters.facilities import AMI_FACILITIES, TSUCHIURA_FACILITIES
from tsukuba_pipeline.adapters.sports_hours import parse_sports_hours, sports_hours, with_hours_checked_by_name
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.records import PlaceRecord

CONTEXT = ExtractContext(today=date(2026, 12, 28))
COLUMNS = ["ID", "名称", "所在地_連結表記", "利用可能曜日", "開始時間", "終了時間", "利用可能日時特記事項", "URL"]
NEW_YEAR = "年末・年始休"


def extract(rows: list[list[str]], adapter=TSUCHIURA_FACILITIES) -> list[PlaceRecord]:
    text = io.StringIO()
    csv.writer(text).writerows([COLUMNS, *rows])
    document = FetchResult(url=adapter.download_url, status=200, content_type="x", body=text.getvalue().encode())
    return list(adapter.extract(document, CONTEXT))


def listed(name: str, opens: str = "9:00", closes: str = "17:00", note: str = NEW_YEAR, number: int = 1) -> list[str]:
    return [f"A{number}", name, "土浦市1-1", "124567", opens, closes, note, "https://www.city.tsuchiura.lg.jp/old.html"]


def tsuchiura(row: list[str], without: str | None = None) -> PlaceRecord:
    others = [name for name in sports_hours("tsuchiura") if name not in (row[1], without)]
    records = extract([row, *(listed(name, number=i + 2) for i, name in enumerate(others))])
    [record] = [record for record in records if record.name == row[1]]
    return record


@pytest.mark.parametrize(
    "name", ["川口運動公園（野球場）", "川口運動公園（陸上競技場）", "川口運動公園（テニスコート）"]
)
def test_the_kawaguchi_sports_park_is_closed_on_mondays_too_although_the_note_of_the_list_names_only_the_new_year(name):
    record = tsuchiura(listed(name, closes="21:00"))
    assert record.closed_days_text == "月曜日（祝日の場合はその翌日）、年末年始（12月29日〜1月3日）"
    assert record.hours_text == "9:00〜21:00"
    assert record.official_url.endswith("/page005963.html")


@pytest.mark.parametrize(
    "name",
    [
        "一中地区公民館",
        "二中地区公民館",
        "三中地区公民館",
        "四中地区公民館",
        "上大津公民館",
        "六中地区公民館",
        "都和公民館",
        "新治地区公民館",
    ],
)
def test_a_community_center_is_closed_on_mondays_and_open_in_the_evening_only_when_a_room_is_booked(name):
    record = tsuchiura(listed(name, closes="22:00", note="祝日（月曜日が祝日の場合翌日も）、年末・年始休"))
    assert record.closed_days_text.startswith("月曜日（祝日の場合は翌日も）、祝日、年末年始（12月29日〜1月3日）")
    assert record.hours_text.startswith("9:00〜17:00（夜間")
    assert "22:00まで" in record.hours_text


def test_the_city_library_closes_two_hours_earlier_on_weekends_and_holidays():
    record = tsuchiura(listed("土浦市立図書館", "10:00", "20:00", "特別整理日、年末・年始休"))
    assert record.hours_text == "平日 10:00〜20:00、土・日曜日と祝日 10:00〜18:00"
    assert record.closed_days_text == "月曜日（第1月曜日と祝日を除く）、年末年始、特別整理日"


def test_every_checked_place_says_whether_it_is_open_on_mondays_because_that_is_what_the_list_leaves_out():
    for name, facts in sports_hours("tsuchiura").items():
        assert "月曜日" in facts.closed_days_text, name


def test_every_entry_points_to_the_city_or_to_the_two_sites_the_city_leaves_a_facility_to():
    for name, facts in sports_hours("tsuchiura").items():
        assert re.match(
            r"https://www\.(?:city\.tsuchiura\.lg|t-lib|nagamine-tsuchiura)\.(?:jp|com)/", facts.official_url
        ), name


def test_a_place_whose_page_agrees_with_the_list_or_could_not_be_read_is_not_in_the_file_and_stays_as_listed():
    left_alone = ["武道館", "新治運動公園（野球場）", "神立公園野球場", "生涯学習館", "市民会館"]
    assert not set(left_alone) & set(sports_hours("tsuchiura"))
    record = tsuchiura(listed("武道館", "8:30", "21:00"))
    assert (record.hours_text, record.closed_days_text) == ("8:30〜21:00。年末・年始休", None)
    assert record.verified_at is None


def checked(**overrides) -> dict:
    entry = {
        "key": "テスト館 本館（ホール）",
        "checked_at": "2026-12-28T01:00:00+09:00",
        "closed_days_text": "月曜日",
        "official_url": "https://www.city.tsuchiura.lg.jp/a.html",
        "evidence": {"closed_days_text": "毎週月曜日"},
    } | overrides
    return parse_sports_hours(json.dumps({"tsuchiura": [entry]}).encode())["tsuchiura"]


def place(name: str = "テスト館　本館(ホール)", key: str = "0001", hours: str | None = None) -> PlaceRecord:
    return PlaceRecord(kind="facility", external_key=key, source_url="https://a.jp/", name=name, hours_text=hours)


def test_a_place_is_found_by_its_name_whatever_the_width_of_its_spaces_and_brackets_and_keeps_its_own_key():
    [record] = with_hours_checked_by_name([place()], checked())
    assert (record.external_key, record.name, record.closed_days_text) == ("0001", "テスト館　本館(ホール)", "月曜日")
    assert record.verified_at == datetime(2026, 12, 27, 16, 0, tzinfo=UTC)


@pytest.mark.parametrize(
    ("hours", "expected"),
    [
        ("9:00〜17:00。年末・年始休", "9:00〜17:00"),
        ("9:00〜17:00", "9:00〜17:00"),
        ("9:00〜17:00。夏は19:00まで", "9:00〜17:00。夏は19:00まで"),
        (None, None),
    ],
)
def test_the_closing_days_in_the_listed_hours_give_way_to_the_ones_read_on_the_page_and_nothing_else_does(
    hours, expected
):
    [record] = with_hours_checked_by_name([place(hours=hours)], checked())
    assert record.hours_text == expected


def test_hours_read_on_the_page_replace_the_listed_ones_as_a_whole():
    facts = checked(hours_text="10:00〜18:00", evidence={"closed_days_text": "月", "hours_text": "10時から18時"})
    [record] = with_hours_checked_by_name([place(hours="9:00〜17:00。年末・年始休")], facts)
    assert record.hours_text == "10:00〜18:00"


@pytest.mark.parametrize("records", [[], [place("別の館")], [place(), place(key="0002")]])
def test_a_checked_name_that_the_list_lacks_or_has_twice_is_an_error_tried_again_each_run_so_no_place_goes_stale(
    records,
):
    with pytest.raises(LookupError, match="テスト館") as raised:
        with_hours_checked_by_name(records, checked())
    assert not isinstance(raised.value, PermanentExtractError)


def test_the_other_cities_that_use_the_same_kind_of_list_have_no_checked_hours_and_stay_as_listed():
    [record] = extract([listed("中央公民館")], AMI_FACILITIES)
    assert (record.hours_text, record.closed_days_text) == ("9:00〜17:00。年末・年始休", None)
