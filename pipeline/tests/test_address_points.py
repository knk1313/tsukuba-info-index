import io

import pytest

from tsukuba_pipeline.address_points import load_address_points

HEADER = (
    "都道府県名,市区町村名,大字・丁目名,小字・通称名,街区符号・地番,座標系番号,Ｘ座標,Ｙ座標,緯度,経度,"
    "住居表示フラグ,代表フラグ,更新前履歴フラグ,更新後履歴フラグ"
)


def points(*rows: str):
    return load_address_points(io.StringIO("\n".join([HEADER, *rows])))


def lot(city, town, number, latitude, longitude, before="0", after="0") -> str:
    return f"茨城県,{city},{town},,{number},9,0,0,{latitude},{longitude},1,1,{before},{after}"


@pytest.mark.parametrize(
    "address",
    [
        "茨城県つくば市二の宮二丁目20番地",
        "茨城県つくば市二の宮二丁目２０番地５",
        "茨城県つくば市二の宮2-20",
        "茨城県つくば市二の宮2-20-3 管理棟1階",
        "つくば市二の宮２丁目２０番３号",
        "茨城県つくば市二の宮2−20",
        "茨城県つくば市二の宮2‐20",
        "茨城県つくば市二の宮2ー20",
    ],
)
def test_an_address_is_placed_at_its_lot_however_the_numbers_are_written(address):
    assert points(lot("つくば市", "二の宮二丁目", "20", 36.06, 140.12)).locate(address) == (36.06, 140.12)


def test_a_town_without_blocks_uses_its_lot_number_and_the_county_and_the_small_ke_may_differ():
    found = points(
        lot("稲敷郡阿見町", "大字阿見", "4699", 36.03, 140.21),
        lot("龍ヶ崎市", "松ヶ丘四丁目", "4", 35.91, 140.18),
    )
    assert found.locate("阿見町阿見4699-4") == (36.03, 140.21)
    assert found.locate("茨城県稲敷郡阿見町大字阿見4699番地4") == (36.03, 140.21)
    assert found.locate("茨城県龍ケ崎市松ケ丘4丁目4番地") == (35.91, 140.18)


@pytest.mark.parametrize(
    "address",
    [
        "茨城県つくば市二の宮二丁目",
        "茨城県つくば市二の宮二丁目21番地",
        "茨城県つくば市二の宮",
        "茨城県つくば市二の宮三丁目20番地",
        "茨城県土浦市二の宮二丁目20番地",
        "茨城県つくば市二の宮二丁目外20番地",
        "",
    ],
)
def test_an_address_known_only_to_its_town_gets_no_point_since_the_middle_of_a_town_can_be_a_kilometre_off(address):
    assert points(lot("つくば市", "二の宮二丁目", "20", 36.06, 140.12)).locate(address) is None


def test_a_lot_split_by_roads_is_placed_at_its_middle_and_one_spread_over_500_metres_gets_no_point():
    split = points(*(lot("つくば市", "二の宮二丁目", "20", latitude, 140.12) for latitude in (36.060, 36.062)))
    assert split.locate("茨城県つくば市二の宮二丁目20番地") == pytest.approx((36.061, 140.12))
    spread = points(*(lot("つくば市", "千現二丁目", "1", latitude, 140.12) for latitude in (36.060, 36.066)))
    assert spread.locate("茨城県つくば市千現2-1-6") is None


def test_outside_the_numbered_blocks_a_point_is_used_only_while_it_stands_for_three_lots_or_fewer():
    def shared_by(count: int, town: str):
        return points(*(lot("つくば市", town, str(100 + n), 36.06, 140.12) for n in range(count)))

    assert shared_by(3, "北条").locate("茨城県つくば市北条100番地1") == (36.06, 140.12)
    assert shared_by(4, "北条").locate("茨城県つくば市北条100番地1") is None
    assert shared_by(4, "春日二丁目").locate("茨城県つくば市春日2-100") == (36.06, 140.12)


def test_a_lot_the_ministry_marks_as_removed_is_not_used():
    kept = lot("つくば市", "二の宮二丁目", "21", 36.07, 140.12)
    for removed in ({"after": "3"}, {"before": "3"}):
        found = points(kept, lot("つくば市", "二の宮二丁目", "20", 36.06, 140.12, **removed))
        assert found.locate("つくば市二の宮2-20") is None
        assert found.locate("つくば市二の宮2-21") == (36.07, 140.12)


def test_the_number_of_an_unknown_block_is_not_taken_for_a_lot_of_the_town_with_the_same_name():
    found = points(lot("つくば市", "北条", "3", 36.17, 140.09))
    assert found.locate("茨城県つくば市北条3丁目5番地") is None
    assert found.locate("茨城県つくば市北条3丁目") is None
    assert found.locate("茨城県つくば市北条3番地") == (36.17, 140.09)


def test_a_file_tells_which_cities_it_covers_and_one_without_any_of_them_is_refused():
    found = points(lot("つくば市", "北条", "3", 36.17, 140.09))
    assert found.covers("茨城県つくば市二の宮1-1")
    assert not found.covers("茨城県守谷市本町1")
    with pytest.raises(ValueError):
        points(lot("水戸市", "中央一丁目", "4", 36.36, 140.47))


def test_a_file_in_another_layout_is_refused():
    with pytest.raises(ValueError):
        load_address_points(io.StringIO("緯度,経度\n36,140"))
