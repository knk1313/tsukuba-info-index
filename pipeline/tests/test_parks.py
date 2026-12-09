import io

import openpyxl

from tsukuba_pipeline.adapters.parks import parse_moriya_parks, parse_tsukuba_parks
from tsukuba_pipeline.adapters.standard_facilities import (
    StandardFacilityOptions,
    classify_spot,
    parse_standard_facilities,
)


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
        ["公園種別", "№", "公園名", "ﾌﾘｶﾞﾅ", "供用開始", "面積", "地区", "所在", None, "有料施設"],
        ["総合", 1, "洞峰公園", "ﾄﾞｳﾎｳ", None, 200000, "谷田部", "二の宮二丁目", "20番地", "あり"],
        ["街区", 1, "小さな公園", "ﾁｲｻﾅ", None, 300, "谷田部", "一丁目", "1番地", None],
        ["地区", 1, "赤塚公園　（県営）", "ｱｶﾂｶ", None, 86000, "谷田部", "稲荷前", "11番地", None],
    )
    records = parse_tsukuba_parks(body)
    assert [(r.name, r.external_key) for r in records] == [("洞峰公園", "総合:1"), ("赤塚公園 （県営）", "地区:1")]
    assert records[0].address == "茨城県つくば市二の宮二丁目20番地"
    assert records[0].kind == "spot" and records[0].category_slug == "park"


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
