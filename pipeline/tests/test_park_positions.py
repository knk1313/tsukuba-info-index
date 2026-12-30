import json
from datetime import UTC, date, datetime, timedelta

import pytest

from tests.test_parks import TSUKUBA_HEADER, workbook
from tests.test_tsukuba_facilities import GROUND, TENNIS
from tsukuba_pipeline.adapters.base import ExtractContext, PermanentExtractError
from tsukuba_pipeline.adapters.park_facilities import DATA_FILE as FACILITIES_FILE
from tsukuba_pipeline.adapters.park_facilities import parse_park_facilities
from tsukuba_pipeline.adapters.park_positions import park_positions, parse_park_positions, with_positions
from tsukuba_pipeline.adapters.parks import MORIYA_PARKS, TSUKUBA_PARKS
from tsukuba_pipeline.adapters.sports_hours import sports_hours
from tsukuba_pipeline.adapters.tsukuba_facilities import TSUKUBA_FACILITIES
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.records import PlaceRecord

CONTEXT = ExtractContext(today=date(2026, 12, 30))
TSUKUBA = park_positions("tsukuba-parks")
MORIYA = park_positions("moriya-parks")


def entry(**overrides) -> dict:
    latitude, longitude = overrides.get("latitude", 36.1), overrides.get("longitude", 140.1)
    data = {
        "name": "テスト公園",
        "latitude": latitude,
        "longitude": longitude,
        "checked_at": "2026-12-30T12:00:00+09:00",
        "official_url": "https://www.city.tsukuba.lg.jp/a.html",
        "official_words": "駅の南、池が3つ",
        "map_url": f"https://maps.gsi.go.jp/#17/{latitude:.6f}/{longitude:.6f}/&base=std",
        "map_match": "駅の南に池が3つある",
    }
    return {**data, **overrides}


def checked(*entries: dict, source: str = "tsukuba-parks"):
    return parse_park_positions(json.dumps({source: list(entries)}, ensure_ascii=False).encode())[source]


def park(**overrides) -> PlaceRecord:
    data = dict(kind="spot", external_key="近隣:1", source_url="https://a.jp/", name="テスト公園", address="つくば市1")
    return PlaceRecord(**{**data, **overrides})


def tsukuba(*names: str) -> dict[str, PlaceRecord]:
    needed = [facts.name for facts in parse_park_facilities(FACILITIES_FILE.read_bytes())] + [p.name for p in TSUKUBA]
    rows = [
        ["近隣", number, name, "", None, 1, "桜", "吾妻四丁目", "3", None, None, None, None]
        for number, name in enumerate(dict.fromkeys([*names, *needed]), 1)
    ]
    document = FetchResult(url=TSUKUBA_PARKS.url, status=200, content_type="x", body=workbook(TSUKUBA_HEADER, *rows))
    return {record.name: record for record in TSUKUBA_PARKS.extract(document, CONTEXT)}


def moriya(*names: str) -> dict[str, PlaceRecord]:
    rows = [
        [number, name, "302", "守谷市本町1番地", "遊具等：複合系遊具"]
        for number, name in enumerate(dict.fromkeys([*names, *(p.name for p in MORIYA)]), 1)
    ]
    body = workbook(["№", "名称", "郵便番号", "住所", "備考"], *rows)
    document = FetchResult(url=MORIYA_PARKS.url, status=200, content_type="x", body=body)
    return {record.name: record for record in MORIYA_PARKS.extract(document, CONTEXT)}


def test_a_park_whose_lot_is_not_in_the_address_points_gets_the_position_checked_by_hand():
    record = tsukuba()["川口公園"]
    assert (record.latitude, record.longitude) == (36.10411, 140.00929)
    record = moriya()["北園森林公園"]
    assert (record.latitude, record.longitude) == (35.9528, 140.0029)


def test_the_position_keeps_the_page_of_the_city_and_the_map_it_was_matched_on_as_its_evidence():
    evidence = tsukuba()["川口公園"].evidence["latitude"]
    assert "https://www.city.tsukuba.lg.jp/" in evidence
    assert "https://maps.gsi.go.jp/#17/36.104110/140.009290/" in evidence


def test_a_park_that_is_not_in_the_file_stays_without_a_position_so_that_it_can_be_located_by_its_address():
    assert (tsukuba("並木公園")["並木公園"].latitude, moriya("星の広場")["星の広場"].latitude) == (None, None)


def test_parks_of_the_same_name_in_two_cities_do_not_share_a_position():
    [facts] = checked(entry(name="さくら公園"))
    [record] = with_positions([park(name="さくら公園")], [facts])
    assert record.latitude == 36.1
    assert moriya("さくら公園")["さくら公園"].latitude is None


def test_the_name_matches_whatever_the_width_and_spaces_since_the_spreadsheet_writes_them_in_its_own_way():
    [record] = with_positions([park(name="赤塚公園 （県営）")], checked(entry(name="赤塚公園(県営)")))
    assert record.latitude == 36.1


def test_a_position_given_by_the_source_wins_over_the_one_read_by_hand():
    [record] = with_positions([park(latitude=36.2, longitude=140.2)], checked(entry()))
    assert (record.latitude, record.longitude, record.evidence) == (36.2, 140.2, {})


def test_reading_a_position_does_not_say_that_the_other_facts_of_the_park_were_verified():
    [record] = with_positions([park()], checked(entry()))
    assert (record.verified_at, record.address) == (None, "つくば市1")


@pytest.mark.parametrize("records", [[], [park(), park(external_key="近隣:2")]])
def test_stops_when_the_park_is_missing_from_the_spreadsheet_or_listed_twice(records):
    with pytest.raises(LookupError, match="テスト公園") as raised:
        with_positions(records, checked(entry()))
    assert not isinstance(raised.value, PermanentExtractError)


@pytest.mark.parametrize(
    "wrong",
    [
        {"latitude": 35.94},
        {"latitude": 140.1, "longitude": 36.1},
        {"longitude": 140.3},
        {"official_words": ""},
        {"map_match": ""},
        {"official_url": "https://www.google.com/maps"},
        {"official_url": "https://www.city.moriya.ibaraki.jp/a.html"},
        {"map_url": "https://www.google.com/maps/@36.1,140.1,17z"},
        {"map_url": "https://maps.gsi.go.jp/#17/36.100500/140.100000/&base=std"},
        {"map_url": "https://maps.gsi.go.jp/#15/36.100000/140.100000/&base=std"},
        {"address": "つくば市1"},
        {"checked_at": (datetime.now(UTC) + timedelta(days=1)).isoformat()},
    ],
)
def test_refuses_a_position_outside_the_city_without_both_pieces_of_evidence_or_not_at_the_center_of_a_close_map(wrong):
    with pytest.raises(ValueError):
        checked(entry(**wrong))


def test_refuses_the_same_park_twice_and_a_source_that_does_not_use_this_file():
    with pytest.raises(ValueError, match="同じ名前"):
        checked(entry(), entry())
    with pytest.raises(ValueError, match="ami-spots"):
        checked(entry(), source="ami-spots")


def sports_facilities(kind: str, header: list) -> dict[str, PlaceRecord]:
    names = [key.removeprefix(f"{kind}:") for key in sports_hours("tsukuba", f"{kind}:")]
    rows = [[None, name, "つくば市金田1603", "野球場", "2面"] for name in [*names, "あたらしい広場"]]
    url = f"https://www.city.tsukuba.lg.jp/material/files/group/41/{kind}.xlsx"
    document = FetchResult(url=url, status=200, content_type="x", body=workbook(header, *rows))
    return {record.external_key: record for record in TSUKUBA_FACILITIES.extract(document, CONTEXT)}


@pytest.mark.parametrize(
    ("kind", "header", "latitude", "longitude"),
    [("tennis", TENNIS, 36.0947, 140.12673), ("ground", GROUND, 36.09302, 140.12777)],
)
def test_a_sports_facility_whose_corrected_address_is_not_in_the_address_points_gets_its_own_position(
    kind, header, latitude, longitude
):
    record = sports_facilities(kind, header)[f"{kind}:さくら運動公園"]
    assert record.address == "茨城県つくば市流星台63"
    assert (record.latitude, record.longitude) == (latitude, longitude)
    assert "https://maps.gsi.go.jp/" in record.evidence["latitude"]


@pytest.mark.parametrize(
    ("kind", "header", "parks"),
    [("tennis", TENNIS, {"さくら運動公園", "小貝川スポーツ公園"}), ("ground", GROUND, {"さくら運動公園", "大池公園"})],
)
def test_the_other_sports_facilities_stay_without_a_position_so_that_they_are_located_by_their_address(
    kind, header, parks
):
    records = sports_facilities(kind, header)
    assert f"{kind}:あたらしい広場" in records
    placed = {key for key, record in records.items() if record.latitude is not None}
    assert placed == {f"{kind}:{park}" for park in parks}


def test_sports_facilities_are_matched_by_key_since_a_park_and_its_courts_share_a_name():
    court = park(external_key="tennis:テスト公園", name="テスト公園 テニスコート")
    ground = park(external_key="ground:テスト公園", name="テスト公園 野球場")
    [facts] = checked(entry(name="tennis:テスト公園"), source="tsukuba-facilities")
    records = with_positions([court, ground], [facts], by="external_key")
    assert [record.latitude for record in records] == [36.1, None]
    with pytest.raises(LookupError, match="tennis:テスト公園"):
        with_positions([ground], [facts], by="external_key")


def test_the_parks_whose_place_could_not_be_settled_with_two_pieces_of_evidence_are_left_out():
    assert {position.name for position in TSUKUBA} == {
        "さくら運動公園",
        "せせらぎ公園",
        "みどりの中央公園",
        "研究学園駅前公園",
        "香取台吉祥公園",
        "桜ニュータウン中央公園",
        "赤塚公園（県営）",
        "川口公園",
        "八坂公園",
    }
    assert {position.name for position in MORIYA} == {"北園森林公園"}


def test_the_castle_ruins_park_stays_without_a_position_while_the_hill_could_be_the_other_park_named_shiroyama():
    parks = moriya("守谷城址公園", "城山公園")
    assert (parks["守谷城址公園"].latitude, parks["城山公園"].latitude) == (None, None)
