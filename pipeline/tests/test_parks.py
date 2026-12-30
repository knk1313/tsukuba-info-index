import io
import logging
from datetime import UTC, date, datetime

import openpyxl
import pytest

from tsukuba_pipeline.adapters.base import ExtractContext, PermanentExtractError
from tsukuba_pipeline.adapters.parks import TSUKUBA_PARKS, parse_moriya_parks, parse_tsukuba_parks
from tsukuba_pipeline.adapters.standard_facilities import (
    StandardFacilityOptions,
    classify_spot,
    parse_standard_facilities,
)
from tsukuba_pipeline.http import FetchResult

TSUKUBA_HEADER = [
    "公園種別",
    "№",
    "公園名",
    "ﾌﾘｶﾞﾅ",
    "供用開始",
    "面積\n(㎡)",
    "地区",
    "所　　在",
    None,
    "有料\n施設",
    "駐車場",
    "公園\nページ",
    "備考",
]


def workbook(*rows) -> bytes:
    book = openpyxl.Workbook()
    for row in rows:
        book.active.append(row)
    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()


def test_tsukuba_keeps_only_larger_park_types_and_builds_addresses():
    body = workbook(
        ["つくば市都市公園一覧"],
        TSUKUBA_HEADER,
        ["総合", 1, "洞峰公園", "ﾄﾞｳﾎｳ", None, 200000, "谷田部", "二の宮二丁目", "20番地", "あり"],
        ["街区", 1, "小さな公園", "ﾁｲｻﾅ", None, 300, "谷田部", "一丁目", "1番地", None],
        ["地区", 1, "赤塚公園　（県営）", "ｱｶﾂｶ", None, 86000, "谷田部", "稲荷前", "11番地", None],
    )
    records = parse_tsukuba_parks(body)
    assert [(r.name, r.external_key) for r in records] == [("洞峰公園", "総合:1"), ("赤塚公園 （県営）", "地区:1")]
    assert records[0].address == "茨城県つくば市二の宮二丁目20番地"
    assert records[0].kind == "spot" and records[0].category_slug == "park"


def tsukuba_park(parking, note=None):
    row = ["近隣", 5, "さくら交通公園", "ｻｸﾗ", None, 12100, "桜", "吾妻四丁目", "３番地３", None, parking, None, note]
    [record] = parse_tsukuba_parks(workbook(TSUKUBA_HEADER, row))
    return record


@pytest.mark.parametrize(
    ("cell", "amenities", "access"),
    [
        ("42台", {"parking": "yes"}, "駐車場42台"),
        ("６台", {"parking": "yes"}, "駐車場6台"),
        ("332台(有料)", {"parking": "yes"}, "駐車場332台（有料）"),
        ("1,000台", {"parking": "yes"}, "駐車場1000台"),
        ("普通車42台、大型車3台", {"parking": "yes"}, "駐車場：普通車42台、大型車3台"),
        ("約50台", {"parking": "yes"}, "駐車場：約50台"),
        ("有", {"parking": "yes"}, None),
        ("無", {"parking": "no"}, None),
        ("なし", {"parking": "no"}, None),
        ("0台", {"parking": "no"}, None),
        ("42 台", {"parking": "yes"}, "駐車場42台"),
        (42, {"parking": "yes"}, "駐車場42台"),
        (0, {"parking": "no"}, None),
        ("なし（近隣に20台）", {"parking": "no"}, "駐車場：なし(近隣に20台)"),
        ("なし、近隣に20台", {"parking": "no"}, "駐車場：なし、近隣に20台"),
        ("なし近隣に20台", {"parking": "no"}, "駐車場：なし近隣に20台"),
        ("無。隣接20台", {"parking": "no"}, "駐車場：無。隣接20台"),
        ("0台（臨時20台）", {"parking": "no"}, "駐車場：0台(臨時20台)"),
        ("無料20台", {"parking": "yes"}, "駐車場：無料20台"),
        ("20台（無断駐車禁止）", {"parking": "yes"}, "駐車場：20台(無断駐車禁止)"),
        ("20台（予約なし）", {"parking": "yes"}, "駐車場：20台(予約なし)"),
        ("普通車20台、大型車なし", {"parking": "yes"}, "駐車場：普通車20台、大型車なし"),
        ("普通車20台、大型車0台", {"parking": "yes"}, "駐車場：普通車20台、大型車0台"),
        (None, {}, None),
        ("調整中", {}, None),
    ],
)
def test_a_tsukuba_park_says_whether_it_has_parking_how_many_cars_fit_and_whether_it_costs(cell, amenities, access):
    record = tsukuba_park(cell)
    assert (record.amenities, record.access_text) == (amenities, access)


@pytest.mark.parametrize(
    "cell",
    [
        "専用なし、隣接20台",
        "近隣に20台、専用なし",
        "なし、障害者用2台あり",
        "0台、障害者用2台",
        "大型車0台、普通車なし",
        "無断駐車禁止、20台",
    ],
)
def test_wording_that_could_mean_either_leaves_parking_unknown_but_still_shows_what_the_city_wrote(cell):
    record = tsukuba_park(cell)
    assert (record.amenities, record.access_text) == ({}, f"駐車場：{cell}")


def test_paid_parking_does_not_make_the_park_itself_paid():
    assert tsukuba_park("332台(有料)").is_free is None


def test_a_note_about_a_tsukuba_park_is_shown_as_its_features_and_no_note_leaves_the_description_empty():
    assert tsukuba_park("42台", "桜・蓮").summary == "特徴：桜、蓮"
    assert tsukuba_park("42台").summary is None


def test_a_tsukuba_park_sheet_without_its_parking_column_is_an_error_tried_again_each_run_so_no_park_goes_stale():
    header = [None if label == "駐車場" else label for label in TSUKUBA_HEADER]
    with pytest.raises(ValueError) as raised:
        parse_tsukuba_parks(workbook(header, ["近隣", 5, "さくら交通公園"]))
    assert not isinstance(raised.value, PermanentExtractError)


def test_moriya_keeps_parks_with_notes_and_skips_green_spaces():
    body = workbook(
        ["№", "名称", "郵便番号", "住所", "備考"],
        [1, "つつじ公園", "302", "守谷市御所ケ丘二丁目6番地", "遊具等：複合系遊具"],
        [2, "北守谷1号緑地", "302", "守谷市御所ケ丘三丁目", "植栽"],
        [3, "名もなき公園", "302", "守谷市松前台", None],
    )
    [record] = parse_moriya_parks(body)
    assert record.name == "つつじ公園"
    assert record.address == "茨城県守谷市御所ケ丘二丁目6番地"
    assert record.summary == "遊具等：複合系遊具"


def test_spot_classifier_separates_museums_parks_and_other_attractions():
    assert classify_spot("予科練平和記念館") == "museum"
    assert classify_spot("霞ヶ浦総合公園") == "park"
    assert classify_spot("あみプレミアム・アウトレット") == "tourist"


def test_standard_tourism_rows_map_parking_access_and_fees():
    header = "ID,名称,所在地_連結表記,料金(基本),料金(詳細),アクセス方法,駐車場情報"
    body = "\n".join(
        [
            header,
            "S1,記念館,茨城県稲敷郡阿見町1,500,一般500円,バス停から徒歩3分,普通車56台",
            "S2,広場,茨城県稲敷郡阿見町2,0,,,なし",
        ]
    ).encode("utf-8-sig")
    options = StandardFacilityOptions(
        city_slug="ami",
        city_name="阿見町",
        prefecture_city_prefix="茨城県稲敷郡阿見町",
        dataset_url="https://example.com",
        kind="spot",
        classifier=lambda name: "tourist",
    )
    first, second = parse_standard_facilities(body, options)
    assert (first.kind, first.fee_text, first.is_free, first.access_text) == (
        "spot",
        "一般500円",
        False,
        "バス停から徒歩3分",
    )
    assert first.amenities == {"parking": "yes"}
    assert (second.is_free, second.amenities) == (True, {"parking": "no"})


@pytest.mark.parametrize(
    ("note", "amenities"),
    [
        (
            "遊具等：一方向ぶらんこ，複合系遊具，サンドボックス型砂場 健康器具：ぶら下がり系",
            {"playground": "yes", "sandbox": "yes"},
        ),
        ("遊具等：複合系遊具 健康器具：ぶら下がり系", {"playground": "yes"}),
        ("遊具等：サンドピット型砂場", {"sandbox": "yes"}),
        ("健康器具：ぶら下がり系，ベンチ系", {}),
        ("春は，桜がきれいです。砂場のような広場と遊具が近くの公園にあります。", {}),
    ],
)
def test_a_moriya_park_has_play_equipment_or_a_sandbox_only_when_the_city_lists_it_and_is_otherwise_unknown(
    note, amenities
):
    body = workbook(
        ["№", "名称", "郵便番号", "住所", "備考"], [1, "つつじ公園", "302", "守谷市御所ケ丘二丁目6番地", note]
    )
    [record] = parse_moriya_parks(body)
    assert (record.amenities, record.summary) == (amenities, note)


def imported(*names):
    rows = [["近隣", number, name, "", None, 1, "桜", "吾妻四丁目", "3"] for number, name in enumerate(names, 1)]
    sheet = workbook(TSUKUBA_HEADER, *rows)
    document = FetchResult(url=TSUKUBA_PARKS.url, status=200, content_type="x", body=sheet)
    records = TSUKUBA_PARKS.extract(document, ExtractContext(today=date(2026, 12, 30)))
    return {record.name: record for record in records}


def test_a_park_with_gates_shows_when_they_are_open_and_the_days_of_the_new_year_they_stay_shut():
    park = imported("洞峰公園", "さくら交通公園")["さくら交通公園"]
    assert (park.external_key, park.hours_text) == ("近隣:2", "9:00〜17:00")
    assert park.closed_days_text == "年末年始（12月28日〜1月4日）"
    assert "木曜日" in park.conditions_text and "月曜日" in park.conditions_text
    assert park.verified_at > datetime(2026, 12, 30, tzinfo=UTC)
    assert park.official_url.endswith("/1002817.html")


def test_a_park_nobody_checked_has_no_hours_since_most_parks_have_no_gate():
    park = imported("洞峰公園", "さくら交通公園")["洞峰公園"]
    assert (park.hours_text, park.closed_days_text, park.verified_at) == (None, None, None)


@pytest.mark.parametrize("names", [("洞峰公園",), ("さくら交通公園", "さくら交通公園", "洞峰公園")])
def test_a_checked_park_gone_or_listed_twice_gives_a_warning_so_the_other_parks_are_still_updated(names, caplog):
    with caplog.at_level(logging.WARNING):
        parks = imported(*names)
    assert "洞峰公園" in parks
    assert all(park.hours_text is None for park in parks.values())
    assert "sports_hours.json" in caplog.text and "さくら交通公園" in caplog.text
