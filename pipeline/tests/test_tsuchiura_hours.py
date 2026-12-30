import csv
import io
import json
import re
from datetime import UTC, date, datetime

import pytest

from tsukuba_pipeline.adapters.base import ExtractContext, PermanentExtractError
from tsukuba_pipeline.adapters.facilities import AMI_FACILITIES, JOSO_FACILITIES, TSUCHIURA_FACILITIES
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
    [record] = [record for record in records if record.external_key == row[0]]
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
    assert record.closed_days_text == "月曜日（第1月曜日と祝日を除く）、年末年始（12月28日〜1月4日）、特別整理日"


def test_every_checked_place_says_whether_it_is_open_on_mondays_because_that_is_what_the_list_leaves_out():
    open_on_mondays = {
        "新治運動公園（テニスコート）",
        "新治運動公園（多目的グラウンド）",
        "新治運動公園（野球場）",
        "武道館",
        "神立地区コミュニティセンター",
    }
    open_from_monday_to_saturday = {
        "ポプラ児童館",
        "都和児童館",
        "新治児童館",
        "子育て交流サロン「のぞみ」",
        "子育て交流サロン「わらべ」",
    }
    without_closing_days = {"神立公園野球場", "水郷プール"}
    for name, facts in sports_hours("tsuchiura").items():
        if name in without_closing_days:
            assert facts.closed_days_text is None, name
            continue
        closed_on_mondays = name not in open_on_mondays | open_from_monday_to_saturday
        assert ("月曜日" in facts.closed_days_text) == closed_on_mondays, name
        if name in open_from_monday_to_saturday:
            assert re.match("月曜日(?:から|～)土曜日", facts.evidence["hours_text"]), name
        if name in open_on_mondays:
            assert re.search("12/28.*開.*1/4.*開|12月28日と1月4日が開館", facts.evidence["closed_days_text"]), name


@pytest.mark.parametrize("branch", ["三中地区", "都和", "神立地区", "新治地区"])
def test_a_branch_library_is_closed_as_long_as_the_main_one_over_the_new_year(branch):
    text = sports_hours("tsuchiura")[f"土浦市立図書館 {branch}分館"].closed_days_text
    assert text == "月曜日（祝日の場合は翌日も）、祝日、年末年始（12月28日〜1月4日）、特別整理日"


def test_the_ancient_site_museum_says_first_that_works_close_it_until_the_spring_of_2028():
    record = tsuchiura(listed("上高津貝塚ふるさと歴史の広場（考古資料館）"))
    assert record.closed_days_text.startswith("2026年9月1日〜2028年4月30日は長寿命化改良工事のため休館。月曜日")
    assert "広場についても全面閉鎖" in record.evidence["closure"]


@pytest.mark.parametrize(("name", "opens"), [("武道館", "8:30")])
def test_a_place_open_on_mondays_gets_the_dates_of_its_new_year_closing_and_keeps_the_hours_of_the_list(name, opens):
    record = tsuchiura(listed(name, opens, "21:00"))
    assert (record.hours_text, record.closed_days_text) == (f"{opens}〜21:00", "年末年始（12月29日〜1月3日）")
    assert record.official_url == "https://www.city.tsuchiura.lg.jp/old.html"


def test_the_community_center_of_kandatsu_is_open_in_the_evening_only_when_a_room_is_booked_and_needs_a_booking():
    center = tsuchiura(listed("神立地区コミュニティセンター", "8:00", "22:00"))
    assert center.hours_text == "8:00〜18:00（夜間の利用がある日は22:00まで）"
    assert center.closed_days_text == "年末年始（12月29日〜1月3日）"
    assert center.reservation_text == (
        "5名以上で団体登録をして、利用日の2か月前から予約する（電話もできる）。3日前までに窓口で申請が要る"
    )


def test_every_entry_points_to_the_city_or_to_the_two_sites_the_city_leaves_a_facility_to():
    for name, facts in sports_hours("tsuchiura").items():
        assert re.match(
            r"https://www\.(?:city\.tsuchiura\.lg|t-lib|nagamine-tsuchiura)\.(?:jp|com)/",
            facts.official_url
            or facts.evidence["closed_days_text"][facts.evidence["closed_days_text"].index("https") :],
        ), name


def test_a_place_with_no_official_dates_for_the_new_year_keeps_the_hours_and_the_note_of_the_list():
    record = tsuchiura(listed("神立公園野球場", "6:00", "21:00"))
    assert (record.hours_text, record.closed_days_text) == ("6:00〜21:00。年末・年始休", None)


def test_a_place_that_closed_for_good_is_not_in_the_file():
    assert "生涯学習館" not in sports_hours("tsuchiura")


def test_the_pool_of_suigo_shows_its_season_and_hours_and_not_the_hours_its_tickets_are_sold():
    pool = tsuchiura(listed("水郷プール", "8:30", "16:00"))
    assert pool.hours_text == "2026年は7月11日〜8月31日 9:00〜17:00（最終入場は16:30まで）"
    assert pool.closed_days_text is None
    assert pool.fee_text == "一般・高校生1,500円、小中学生750円、4歳〜就学前250円、3歳以下無料（2026年の料金）"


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


def of_city(adapter, name: str, note: str = NEW_YEAR) -> PlaceRecord:
    names = [name, *(checked for checked in sports_hours(adapter.options.city_slug) if checked != name)]
    records = extract([listed(each, note=note, number=i + 1) for i, each in enumerate(names)], adapter)
    [record] = [record for record in records if record.external_key == "A1"]
    return record


@pytest.mark.parametrize(("adapter", "name"), [(AMI_FACILITIES, "阿見町立中央公民館"), (JOSO_FACILITIES, "武道館")])
def test_a_place_of_the_other_cities_that_was_not_checked_stays_as_listed(adapter, name):
    record = of_city(adapter, name)
    assert (record.hours_text, record.closed_days_text) == ("9:00〜17:00。年末・年始休", None)


@pytest.mark.parametrize(
    ("adapter", "name", "closed"),
    [
        (JOSO_FACILITIES, "三妻公民館", "第1・第3月曜日（祝日の場合は翌日）、年末年始（12月29日〜1月3日）"),
        (JOSO_FACILITIES, "水海道児童センター", "第1・第3月曜日（祝日の場合は翌日）、年末年始（12月29日〜1月3日）"),
        (JOSO_FACILITIES, "生涯学習センター", "月曜日（祝日の場合は次の平日）、年末年始（12月27日〜1月4日）"),
        (JOSO_FACILITIES, "豊田文化センター", "年末年始（12月28日〜1月4日）"),
        (AMI_FACILITIES, "総合運動公園管理棟", "第1月曜日（祝日の場合は翌日）、年末年始（12月29日〜1月4日）"),
        (AMI_FACILITIES, "阿見町町民体育館", "月曜日（祝日の場合は翌日も）、祝日、年末年始（12月28日〜1月4日）"),
    ],
)
def test_a_place_of_joso_or_ami_gets_hours_without_the_note_of_the_list_and_the_closing_days_of_its_official_page(
    adapter, name, closed
):
    record = of_city(adapter, name, note="月曜日が休日のときはその翌日が休館日")
    assert record.closed_days_text == closed
    assert record.hours_text.startswith("9:00〜")


@pytest.mark.parametrize(
    ("name", "hours"),
    [
        ("総合運動公園町民球場", "9:00〜17:00（5〜10月の土・日曜日は7:00から）"),
        ("総合運動公園陸上競技場", "9:00〜17:00（5〜10月の土・日曜日は7:00〜19:00）"),
        ("総合運動公園管理棟", "9:00〜17:00。季節による変更あり"),
    ],
)
def test_the_sports_park_of_ami_shows_the_hours_of_its_page_except_the_office_whose_hours_the_page_leaves_out(
    name, hours
):
    assert of_city(AMI_FACILITIES, name, note="季節による変更あり").hours_text == hours


def test_every_entry_of_joso_and_ami_links_the_top_page_as_the_two_sites_ask_and_keeps_the_page_read_as_evidence():
    for city, host in (("joso", "https://www.city.joso.lg.jp/"), ("ami", "https://www.town.ami.lg.jp/")):
        for name, facts in sports_hours(city).items():
            assert facts.official_url == host, name
            read = facts.evidence["closed_days_text" if facts.closed_days_text else "conditions_text"]
            assert re.search(rf"（{re.escape(host)}.+）$", read), name
            assert facts.closed_days_text is None or "年末年始（12月" in facts.closed_days_text, name


def test_the_community_center_of_mitsukaido_that_closed_for_good_is_given_no_new_hours():
    assert "水海道公民館" not in sports_hours("joso")
