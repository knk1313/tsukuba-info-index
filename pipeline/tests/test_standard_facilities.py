import pytest

from tsukuba_pipeline.adapters.standard_facilities import (
    StandardFacilityOptions,
    classify_facility,
    parse_standard_facilities,
)

OPTIONS = StandardFacilityOptions(
    city_slug="tsuchiura",
    city_name="土浦市",
    prefecture_city_prefix="茨城県土浦市",
    dataset_url="https://example.com/opendata",
)

HEADER = "ID,名称,所在地_連結表記,緯度,経度,利用可能曜日,開始時間,終了時間,利用可能時間特記事項,説明,URL,飲食可否"


def csv_bytes(*rows: str, encoding: str = "utf-8-sig") -> bytes:
    return "\n".join([HEADER, *rows]).encode(encoding)


@pytest.mark.parametrize(
    ("name", "expected"),
    [
        ("土浦市立図書館", "library"),
        ("阿見町町民体育館", "sports"),
        ("市民会館", "culture"),
        ("生涯学習館", "study-space"),
        ("一中地区公民館", "community-center"),
        ("都和児童館", "childcare"),
        ("水海道児童センター", "childcare"),
        ("あみ子育て支援センター", "childcare"),
        ("子育て交流サロン「わらべ」", "childcare"),
        ("都和児童クラブ", None),
        ("子育て支援保育園", None),
        ("図書館前駐車場", None),
        ("中央小学校", None),
        ("亀城プラザ", None),
    ],
)
def test_classifies_by_name_and_lets_exclusions_win(name, expected):
    assert classify_facility(name) == expected


def test_keeps_only_target_categories_and_maps_columns():
    records = parse_standard_facilities(
        csv_bytes(
            "A1,土浦市立図書館,茨城県土浦市大和町1-1,36.08,140.20,月火水木金,10:00,20:00,年末年始休,市の図書館,https://example.com/lib,否",
            "A2,土浦市役所,茨城県土浦市大和町9-1,36.08,140.20,,,,,,,",
        ),
        OPTIONS,
    )
    assert [r.name for r in records] == ["土浦市立図書館"]
    library = records[0]
    assert library.category_slug == "library"
    assert library.external_key == "A1"
    assert library.hours_text == "10:00〜20:00（月火水木金）。年末年始休"
    assert library.summary == "市の図書館"
    assert library.official_url == "https://example.com/lib"
    assert library.source_url == "https://example.com/lib"
    assert library.amenities == {"food_allowed": "no"}
    assert (library.latitude, library.longitude) == (36.08, 140.20)


def test_does_not_interpret_numeric_weekday_codes_whose_meaning_is_not_stated():
    records = parse_standard_facilities(csv_bytes("A1,中央公民館,茨城県土浦市1,,,124567,9:00,22:00,,,,"), OPTIONS)
    assert records[0].hours_text == "9:00〜22:00"


def test_drops_coordinates_outside_the_region_instead_of_guessing_their_system():
    records = parse_standard_facilities(csv_bytes("A1,中央公民館,茨城県土浦市1,11641.4,-1988.43,,,,,,,"), OPTIONS)
    assert records[0].latitude is None and records[0].longitude is None


def test_prefixes_addresses_that_lack_the_municipality():
    records = parse_standard_facilities(csv_bytes("A1,中央公民館,大和町1-1,,,,,,,,,"), OPTIONS)
    assert records[0].address == "茨城県土浦市大和町1-1"


def test_falls_back_to_name_keys_when_dataset_ids_collide():
    records = parse_standard_facilities(
        csv_bytes("1.10E+11,東公民館,茨城県土浦市1,,,,,,,,,", "1.10E+11,西公民館,茨城県土浦市2,,,,,,,,,"), OPTIONS
    )
    assert [r.external_key for r in records] == ["name:東公民館", "name:西公民館"]


def test_reads_shift_jis_files():
    records = parse_standard_facilities(csv_bytes("A1,中央公民館,茨城県土浦市1,,,,,,,,,", encoding="cp932"), OPTIONS)
    assert records[0].name == "中央公民館"


def test_uses_the_dataset_url_when_a_row_has_no_page():
    records = parse_standard_facilities(csv_bytes("A1,中央公民館,茨城県土浦市1,,,,,,,,,"), OPTIONS)
    assert records[0].source_url == "https://example.com/opendata"
    assert records[0].official_url is None
