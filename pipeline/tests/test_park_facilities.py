import json
import re
from datetime import UTC, date, datetime, timedelta
from urllib.parse import urlsplit

import pytest

from tests.test_parks import TSUKUBA_HEADER, workbook
from tsukuba_pipeline.adapters.base import ExtractContext, PermanentExtractError
from tsukuba_pipeline.adapters.park_facilities import DATA_FILE, parse_park_facilities, with_facilities
from tsukuba_pipeline.adapters.park_positions import park_positions
from tsukuba_pipeline.adapters.parks import MORIYA_PARKS, TSUKUBA_PARKS
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.records import PlaceRecord

CONTEXT = ExtractContext(today=date(2026, 12, 28))
CHECKED = {park.name: park for park in parse_park_facilities(DATA_FILE.read_bytes())}


def entry(**overrides) -> dict:
    data = {
        "name": "テスト公園",
        "checked_at": "2026-12-28T20:22:00+09:00",
        "facilities": [
            {"name": "テニスコート", "count": "2面", "note": "1面2時間530円"},
            {"name": "野球場"},
        ],
        "official_url": "https://www.city.tsukuba.lg.jp/a.html",
        "evidence": {"facilities": "テニスコート 2面、野球場 あり"},
    }
    return {**data, **overrides}


def checked(**overrides):
    return parse_park_facilities(json.dumps([entry(**overrides)], ensure_ascii=False).encode())


def park(**overrides) -> PlaceRecord:
    data = dict(kind="spot", external_key="近隣:1", source_url="https://a.jp/", name="テスト公園")
    return PlaceRecord(**{**data, **overrides})


def free_parking(**overrides):
    [facts] = checked(free_parking=True, evidence={"facilities": "a", "free_parking": "駐車場 無料"})
    [record] = with_facilities([park(**overrides)], [facts])
    return record.access_text


def tsukuba(*parks: tuple[str, str | None, str | None]) -> dict[str, PlaceRecord]:
    named = {name for name, _, _ in parks}
    needed = dict.fromkeys([*CHECKED, *(position.name for position in park_positions("tsukuba-parks"))])
    rows = [*parks, *((name, None, None) for name in needed if name not in named)]
    sheet = [
        ["近隣", i, name, "", None, 1, "桜", "一丁目", "1番地", None, parking, None, note]
        for i, (name, parking, note) in enumerate(rows, 1)
    ]
    body = workbook(TSUKUBA_HEADER, *sheet)
    document = FetchResult(url=TSUKUBA_PARKS.url, status=200, content_type="x", body=body)
    return {record.name: record for record in TSUKUBA_PARKS.extract(document, CONTEXT)}


def test_a_park_lists_its_facilities_with_their_number_and_fee_before_the_features_of_the_spreadsheet():
    record = tsukuba(("大池公園", "150台", "桜・蓮"))["大池公園"]
    assert (
        record.summary == "施設：テニスコート2面（1面2時間530円）、野球場（2時間30分1,060円、硬式は不可）。特徴：桜、蓮"
    )
    assert record.access_text == "駐車場150台（無料）"
    assert record.official_url == "https://www.city.tsukuba.lg.jp/shisetsu/kouensports/kouen/1002806.html"
    assert record.verified_at == datetime(2026, 12, 28, 11, 32, tzinfo=UTC)
    assert "1001688.html" in record.evidence["facilities"]


def test_a_park_without_features_shows_only_its_facilities():
    [record] = with_facilities([park()], checked())
    assert record.summary == "施設：テニスコート2面（1面2時間530円）、野球場"


def test_the_fee_of_a_court_does_not_become_the_fee_of_the_park_since_walking_in_costs_nothing():
    for record in tsukuba().values():
        assert (record.is_free, record.fee_text) == (None, None)


def test_a_park_that_was_not_checked_stays_as_the_spreadsheet_has_it():
    record = tsukuba(("洞峰公園", "332台(有料)", "桜"))["洞峰公園"]
    assert (record.summary, record.access_text) == ("特徴：桜", "駐車場332台（有料）")
    assert (record.verified_at, record.evidence) == (None, {"official_url": "洞峰公園"})


def test_the_parks_of_moriya_are_read_without_these_facilities():
    body = workbook(
        ["№", "名称", "郵便番号", "住所", "備考"],
        [1, "大池公園", "302", "守谷市御所ケ丘二丁目6番地", "遊具等：複合系遊具"],
        *([2, position.name, "302", "守谷市本町", "広場"] for position in park_positions("moriya-parks")),
    )
    document = FetchResult(url=MORIYA_PARKS.url, status=200, content_type="x", body=body)
    record, *_ = MORIYA_PARKS.extract(document, CONTEXT)
    assert (record.summary, record.official_url) == ("遊具等：複合系遊具", None)


@pytest.mark.parametrize(
    ("access", "shown"),
    [
        ("駐車場42台", "駐車場42台（無料）"),
        ("駐車場42台（有料）", "駐車場42台（有料）"),
        ("駐車場：約50台", "駐車場：約50台"),
        (None, None),
    ],
)
def test_free_parking_is_added_only_to_a_plain_number_of_spaces_and_never_over_a_spreadsheet_that_says_paid(
    access, shown
):
    assert free_parking(access_text=access) == shown


def test_a_park_whose_parking_the_city_page_does_not_call_free_does_not_say_so():
    parks = tsukuba(("二の宮公園", "85台(有料)", None), ("松見公園", "53台(有料)", None))
    assert parks["二の宮公園"].access_text == "駐車場85台（有料）"
    assert parks["松見公園"].access_text == "駐車場53台（有料）"
    [record] = with_facilities([park(access_text="駐車場10台")], checked())
    assert record.access_text == "駐車場10台"


def test_the_tower_and_the_park_with_go_karts_give_their_hours_and_closed_days_since_a_family_would_come_on_a_monday():
    tower, karts = CHECKED["松見公園"], CHECKED["さくら交通公園"]
    assert tower.closed_days_text == "展望塔は第2・第4月曜日、12月29日〜1月3日"
    assert karts.hours_text == "9:00〜17:00。ゴーカートと貸し自転車は10:00〜16:30"
    assert karts.closed_days_text == "12月28日〜1月4日。ゴーカートと貸し自転車は月曜日（祝日の場合は火曜日）も休み"
    assert "木曜日" in karts.conditions_text
    [record] = with_facilities([park(name="さくら交通公園")], [karts])
    assert (record.hours_text, record.conditions_text) == (karts.hours_text, karts.conditions_text)


def test_the_central_park_gives_no_amounts_because_they_are_what_an_organizer_pays_and_not_a_visitor():
    assert CHECKED["中央公園"].text == "施設：さくら民家園（無料）、水の広場、つくば市民ギャラリー"


def test_a_ball_field_says_which_ball_it_refuses_so_that_no_team_comes_for_nothing():
    fields = {
        name: facility.note
        for name, facts in CHECKED.items()
        for facility in facts.facilities
        if facility.name == "野球場"
    }
    refused = {name: note.rsplit("、", 1)[-1] for name, note in fields.items()}
    assert refused == {
        **dict.fromkeys(("大池公園", "手代木公園", "桜南スポーツ公園", "羽成公園"), "硬式は不可"),
        "大崎公園": "硬式は中学生以下だけ",
        **dict.fromkeys(("さくら運動公園", "茎崎運動公園"), "ソフトボールは不可"),
        "小貝川スポーツ公園": "2時間30分1,060円",
    }


def test_a_pool_and_a_ball_field_that_open_only_part_of_the_year_say_when():
    for park_facts in CHECKED.values():
        for facility in park_facts.facilities:
            if facility.name == "プール":
                assert "7・8月" in facility.note
    for name in ("さくら運動公園", "茎崎運動公園"):
        [field] = [facility for facility in CHECKED[name].facilities if facility.name == "野球場"]
        assert "12〜2月は休み" in field.note


def test_play_equipment_is_not_written_here_since_the_park_map_shows_it_from_a_list_with_its_own_evidence():
    assert not re.search("遊具|砂場", DATA_FILE.read_text())


def test_a_checked_park_that_the_spreadsheet_no_longer_names_is_an_error_tried_again_each_run_so_no_park_goes_stale():
    for records in ([park(name="別の公園")], [park(), park(external_key="近隣:2")]):
        with pytest.raises(LookupError, match="テスト公園") as raised:
            with_facilities(records, checked())
        assert not isinstance(raised.value, PermanentExtractError)


@pytest.mark.parametrize(
    "wrong",
    [
        {"facilities": []},
        {"facilities": [{"name": "テニスコート。野球場"}]},
        {"facilities": [{"name": "テニスコート", "note": "1面530円。照明220円"}]},
        {"facilities": [{"name": "テニスコート、野球場"}]},
        {"facilities": [{"name": "テニスコート（人工芝）"}]},
        {"facilities": [{"name": "テニスコート", "note": "530円（1面）"}]},
        {"evidence": {}},
        {"hours_text": "9:00〜17:00"},
        {"free_parking": True},
        {"evidence": {"facilities": "a", "hours_text": "午前9時"}},
        {"official_url": "http://www.city.tsukuba.lg.jp/a.html"},
        {"checked_at": "2026-12-28T20:22:00"},
        {"checked_at": (datetime.now(UTC) + timedelta(days=1)).isoformat()},
        {"fee": "530円"},
    ],
)
def test_refuses_facts_without_the_words_of_the_page_and_names_or_notes_that_the_site_would_cut_in_the_wrong_place(
    wrong,
):
    with pytest.raises(ValueError):
        checked(**wrong)


def test_refuses_the_same_park_twice():
    with pytest.raises(ValueError, match="同じ名前"):
        parse_park_facilities(json.dumps([entry(), entry()]).encode())


def test_every_park_links_to_its_own_page_of_the_city_and_quotes_the_page_of_paid_facilities():
    pages = [park_facts.official_url for park_facts in CHECKED.values()]
    assert len(set(pages)) == len(pages) == 21
    assert {urlsplit(page).hostname for page in pages} == {"www.city.tsukuba.lg.jp"}
    for park_facts in CHECKED.values():
        assert all("1001688.html" in words for words in park_facts.evidence.values())
