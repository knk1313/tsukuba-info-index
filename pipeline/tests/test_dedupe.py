import pytest

from tsukuba_pipeline.dedupe import (
    is_duplicate_candidate,
    is_part_of,
    name_similarity,
    normalize_address,
    normalize_name,
    place_duplicate,
)


def test_normalization_ignores_width_and_spaces():
    assert normalize_name("土浦市立　図書館") == normalize_name("土浦市立図書館")
    assert normalize_name("ＡＢＣホール") == "abcホール"


def test_bracketed_parts_are_kept_because_they_name_different_facilities():
    assert not is_duplicate_candidate("川口運動公園（野球場）", "川口運動公園（陸上競技場）")
    assert is_duplicate_candidate("土浦市立図書館（アルカス土浦内）", "土浦市立図書館")


@pytest.mark.parametrize(
    ("a", "b", "expected"),
    [
        ("土浦市立図書館", "土浦市立 図書館", True),
        ("阿見町立中央公民館", "中央公民館", True),
        ("一中地区公民館", "二中地区公民館", False),
        ("市民会館", "博物館", False),
    ],
)
def test_flags_names_that_are_similar_enough_to_check(a, b, expected):
    assert is_duplicate_candidate(a, b) is expected


def test_empty_names_are_never_similar():
    assert name_similarity("　・　", "、。") == 0.0


def test_a_short_name_contained_in_a_longer_one_counts_only_from_four_characters():
    assert name_similarity("阿見町立中央公民館", "中央公民館") == 0.8
    assert name_similarity("市民ホール", "ホール") < 0.6


from tsukuba_pipeline.dedupe import match_venue  # noqa: E402

PLACES = [
    ("p1", "中央公民館"),
    ("p2", "守谷中央図書館"),
    ("p3", "常総運動公園"),
    ("p4", "常総運動公園"),
    ("p5", "文化会館"),
]


def test_links_a_venue_that_contains_a_place_name_of_four_or_more_characters():
    assert match_venue("もりりん中央 ホール[もりりん中央（中央公民館）]", PLACES) == "p1"


def test_prefers_the_longest_contained_place_name():
    assert match_venue("守谷中央図書館 2階", PLACES + [("p6", "中央図書館")]) == "p2"


def test_does_not_link_when_two_different_places_match_equally():
    assert match_venue("常総運動公園総合体育館", PLACES) is None


def test_ignores_short_names_that_would_match_by_chance():
    assert match_venue("市民会館", [("p7", "会館")]) is None


def test_does_not_link_without_a_venue():
    assert match_venue(None, PLACES) is None


@pytest.mark.parametrize(
    ("a", "b"),
    [
        ("茨城県守谷市松ケ丘4丁目4番地", "茨城県守谷市松ケ丘四丁目4番地"),
        ("茨城県稲敷郡阿見町廻戸5-1", "茨城県稲敷郡阿見町大字廻戸5番地1"),
        ("茨城県つくば市竹園１丁目８番地１", "つくば市竹園一丁目8-1"),
        ("茨城県守谷市本町２９７番５", "茨城県守谷市本町297-5"),
    ],
)
def test_addresses_written_differently_normalize_to_the_same_text(a, b):
    assert normalize_address(a) == normalize_address(b)


def test_different_addresses_stay_different():
    assert normalize_address("茨城県つくば市吾妻二丁目7番地5") != normalize_address("茨城県つくば市みどりの中央13番地")


@pytest.mark.parametrize(
    ("whole", "part"),
    [
        ("板戸井公園", "板戸井公園野球場"),
        ("松ケ丘公園", "松ケ丘公園テニスコート"),
        ("大利根運動公園", "大利根運動公園 野球場"),
        ("花畑近隣公園", "花畑近隣公園 ソフトボール場"),
        ("茎崎運動公園", "茎崎運動公園 野球場・多目的広場"),
    ],
)
def test_a_facility_inside_a_park_is_part_of_it_not_a_duplicate(whole, part):
    assert is_part_of(whole, part)
    assert is_part_of(part, whole)


def test_a_longer_name_that_is_not_a_facility_type_is_not_treated_as_a_part():
    assert not is_part_of("中央公園", "みどりの中央公園")
    assert not is_part_of("常総運動公園", "常総運動公園")
    assert not is_part_of("茎崎運動公園", "茎崎運動公園 野球場・西館")


def test_places_with_locations_are_duplicates_only_when_close():
    assert place_duplicate("予科練平和記念館", "阿見町予科練平和記念館", distance=28, addresses=(None, None))
    assert not place_duplicate("土浦市立図書館", "土浦市立図書館　都和分館", distance=4290, addresses=(None, None))


def test_places_without_a_location_are_duplicates_when_names_match_and_addresses_are_the_same():
    same = ("茨城県守谷市野木崎4700番地", "茨城県守谷市野木崎4700番地")
    assert place_duplicate("常総運動公園", "常総運動公園", distance=None, addresses=same)
    assert not place_duplicate(
        "中央公園",
        "みどりの中央公園",
        distance=None,
        addresses=("つくば市吾妻二丁目7番地5", "つくば市みどりの中央13番地"),
    )


def test_places_without_a_location_and_without_an_address_are_never_flagged_on_the_name_alone():
    assert not place_duplicate("常総運動公園", "常総運動公園", distance=None, addresses=(None, "茨城県守谷市野木崎"))


def test_a_facility_inside_a_park_at_the_same_address_is_not_a_duplicate():
    same = ("茨城県守谷市薬師台四丁目3番地", "茨城県守谷市薬師台四丁目3番地")
    assert not place_duplicate("板戸井公園", "板戸井公園野球場", distance=None, addresses=same)


def test_an_event_held_at_several_numbered_venues_is_linked_to_none_of_them():
    places = [("1", "みどりのプール"), ("2", "豊里体育館")]
    assert match_venue("(1)大穂交流センター (2)みどりのプール (3)市役所コミュニティ棟", places) is None
    assert match_venue("①大穂交流センター②みどりのプール", places) is None
    assert match_venue("⑴大穂交流センター ⑵みどりのプール", places) is None
    assert match_venue("( 1 )大穂交流センター ( 2 )みどりのプール", places) is None
    assert match_venue("みどりのプール(2階)", places) == "1"
    assert match_venue("みどりのプール 会議室(2)", places) == "1"


def test_an_event_that_lists_two_registered_places_is_linked_to_neither():
    places = [("1", "取手市民会館"), ("2", "取手緑地運動公園")]
    assert match_venue("取手市民会館（式典）、取手緑地運動公園（消防演技）", places) is None


def test_an_event_that_lists_one_registered_place_among_others_is_linked_to_it():
    places = [("1", "取手市民会館"), ("2", "取手緑地運動公園")]
    assert match_venue("駅前広場、取手市民会館", places) == "1"
    assert match_venue("取手市民会館 大ホール、取手市民会館 会議室", places) == "1"
    assert match_venue("取手市民会館（大ホール、会議室）", places) == "1"


def test_a_place_registered_with_its_municipality_is_found_by_the_short_name_events_use():
    places = [("1", "阿見町立かすみ公民館"), ("2", "阿見町立中央公民館"), ("3", "つくば市立中央図書館")]
    assert match_venue("かすみ公民館 1階 多目的ホール", places) == "1"
    assert match_venue("阿見町立中央公民館 3階", places) == "2"
    assert match_venue("つくば市 中央図書館 集会室", places) == "3"


@pytest.mark.parametrize("venue", ["土浦市立中央公民館", "龍ケ崎市中央公民館", "石下中央公民館", "北中央公民館"])
def test_a_short_name_inside_the_name_of_another_place_is_not_linked(venue):
    assert match_venue(venue, [("1", "阿見町立中央公民館")]) is None


def test_a_name_too_short_without_its_municipality_is_only_found_in_full():
    places = [("1", "土浦市立図書館")]
    assert match_venue("図書館", places) is None
    assert match_venue("土浦市立図書館 研修室", places) == "1"


def test_the_nicknames_of_the_community_centers_in_moriya_are_known():
    venue = "もりりん中央（守谷市百合ケ丘二丁目2540番地の1）2階 集会室"
    assert match_venue(venue, PLACES) == "p1"
    assert match_venue("もりりん北守谷", [("1", "北守谷公民館"), ("2", "中央公民館")]) == "1"


@pytest.mark.parametrize(
    ("name", "venues"),
    [
        ("もりりん中央（中央公民館）", ["もりりん中央 ホール", "中央公民館", "もりりん中央（守谷市百合ケ丘二丁目）"]),
        ("もりりん高野（高野公民館）", ["もりりん高野", "高野公民館 和室"]),
        (
            "クラフトシビックホール土浦（土浦市民会館）",
            ["クラフトシビックホール土浦 大ホール", "土浦市民会館", "市民会館"],
        ),
        ("H-NACヒューナックアクアパーク水郷（水郷プール）", ["水郷プール"]),
        ("田中冷設神立野球場（神立公園野球場）", ["神立公園野球場"]),
        ("LIXIL石下総合体育館", ["石下総合体育館", "LIXIL石下総合体育館"]),
        ("地域交流センター（豊田城）", ["地域交流センター ホール"]),
        (
            "まつうらわくわくパークあみ（あみ子育て支援センター）",
            ["あみ子育て支援センター", "まつうらわくわくパークあみ"],
        ),
        ("総合保健福祉会館（さわやかセンター）", ["総合保健福祉会館"]),
    ],
)
def test_an_event_finds_a_renamed_place_by_its_old_name_and_by_its_new_one(name, venues):
    for venue in venues:
        assert match_venue(venue, [("1", name), ("2", "別の施設")]) == "1", venue


def test_an_event_in_a_sports_park_is_not_linked_to_the_only_court_left_with_the_old_kind_of_name():
    parks = [
        ("1", "J:COMスタジアム土浦（川口運動公園野球場）"),
        ("2", "J:COMフィールド土浦（川口運動公園陸上競技場）"),
        ("3", "川口運動公園（テニスコート）"),
        ("4", "雅電設ファミリー球場新治（新治運動公園野球場）"),
        ("5", "つくば電気通信新治グラウンド（新治運動公園多目的グラウンド）"),
        ("6", "新治運動公園（テニスコート）"),
    ]
    assert match_venue("川口運動公園", parks) is None
    assert match_venue("新治運動公園", parks) is None
    assert match_venue("J:COMフィールド土浦（川口運動公園陸上競技場）", parks) == "2"
    assert match_venue("J:COMスタジアム土浦", parks) == "1"


@pytest.mark.parametrize(
    ("venue", "name"),
    [
        ("筑波大学 中央図書館", "つくば市立中央図書館"),
        ("土浦市 中央公民館", "阿見町立中央公民館"),
        ("取手市保健センター", "守谷市保健センター"),
        ("つくばみらい市 保健センター", "守谷市保健センター"),
        ("茨城県立医療大学（中央図書館）", "阿見町立中央図書館"),
        ("児童公園", "田町児童公園"),
    ],
)
def test_a_short_name_is_only_trusted_at_the_start_or_right_after_its_own_municipality(venue, name):
    assert match_venue(venue, [("1", name)]) is None


@pytest.mark.parametrize(
    ("venue", "name"),
    [
        ("保健センター 2階", "守谷市保健センター"),
        ("守谷市 保健センター", "守谷市保健センター"),
        ("市民交流プラザ", "守谷市市民交流プラザ"),
        ("市役所コミュニティ棟", "つくば市役所コミュニティ棟"),
        ("国際交流研修センター 大ホール", "国際交流研修センター（ログハウス）"),
        ("守谷市民交流館", "守谷市民交流館（モリヤガーレ）"),
        ("モリヤガーレ 多目的ホール", "守谷市民交流館（モリヤガーレ）"),
    ],
)
def test_a_venue_written_without_the_city_the_brackets_or_by_its_nickname_is_found(venue, name):
    assert match_venue(venue, [("1", name)]) == "1"


def test_a_park_is_not_taken_for_the_hall_whose_nickname_is_part_of_its_name():
    assert match_venue("ログハウス公園", [("1", "国際交流研修センター（ログハウス）")]) is None


from tsukuba_pipeline.dedupe import is_same_event  # noqa: E402


@pytest.mark.parametrize(
    ("a", "b"),
    [
        ("令和9年牛久市消防出初式", "消防出初式"),
        ("第39回小田地区どんど焼き", "第39回小田地区どんど焼き【1月16日開催】"),
        ("第18回 笑いヨガ大会 in 龍ヶ崎", "笑いヨガ大会in龍ケ崎"),
        ("本の福袋『福BOOK』", "本の福袋 福BOOK"),
    ],
)
def test_the_year_the_edition_the_city_and_signs_do_not_make_another_event(a, b):
    assert is_same_event(a, b, "駅前広場", "駅前広場")
    assert is_same_event(b, a, "駅前広場", None) is is_same_event(a, b, None, "駅前広場")


@pytest.mark.parametrize(
    ("a", "b"),
    [
        ("第49回牛久シティマラソン", "牛久シティマラソンに伴う交通規制のお知らせ"),
        ("筑波山梅まつり", "筑波山梅まつり ガマの油売り口上"),
        ("つくば市民大学 第1回", "つくば市民大学 第2回"),
        ("第3回", "第4回"),
    ],
)
def test_a_name_with_other_words_or_another_edition_is_another_event(a, b):
    assert not is_same_event(a, b, None, None)
    assert not is_same_event(a, b, "駅前広場", "駅前広場")


@pytest.mark.parametrize(
    ("a", "b"),
    [
        ("小田小学校校庭", "吉沼小学校校庭"),
        ("北部公民館", "南部公民館"),
        ("もりりん中央", "もりりん郷州"),
        ("中央生涯学習センター", "エスカード生涯学習センター"),
        ("ノバホール", "つくばカピオ"),
    ],
)
def test_the_same_name_at_another_venue_is_another_event(a, b):
    assert not is_same_event("地区のどんど焼き大会", "地区のどんど焼き大会", a, b)


def test_a_common_name_is_the_same_event_only_when_both_venues_are_known_and_match():
    assert is_same_event("おはなし会", "おはなし会", "牛久市立中央図書館", "中央図書館")
    assert not is_same_event("おはなし会", "おはなし会", "牛久市立中央図書館", None)
    assert is_same_event("0歳からのコンサート", "0歳からのコンサート", "ノバホール", None)


def test_two_sources_that_read_one_page_may_list_its_venues_differently_as_long_as_a_main_venue_agrees():
    a, b = "龍ケ崎リレーマラソン大会2027", "龍ケ崎リレーマラソン大会"
    picked = "AIメカテックフィールド龍ケ崎（たつのこフィールド）、龍ヶ岡公園特設コース"
    listed = "メカテックフィールド龍ケ崎（龍ケ崎市陸上競技場「たつのこフィールド」）"
    assert is_same_event(a, b, picked, listed, same_page=True)
    assert is_same_event(b, a, listed, picked, same_page=True)
    assert not is_same_event(a, b, picked, listed)


@pytest.mark.parametrize(
    ("a", "b"),
    [
        ("ウエルシアつくば桜店", "ウエルシアつくば学園店"),
        ("中央公民館（2階会議室）", "藤代公民館（2階会議室）"),
    ],
    ids=["another shop", "the same room name in another hall"],
)
def test_one_page_that_lists_the_same_event_at_two_venues_keeps_them_apart(a, b):
    assert not is_same_event("地区のどんど焼き大会", "地区のどんど焼き大会", a, b, same_page=True)


@pytest.mark.parametrize(
    ("a", "b"),
    [
        ("龍ケ崎リレーマラソン大会", "未就学児を対象としたオープニングイベント"),
        ("つくば市民大学 第1回", "つくば市民大学 第2回"),
    ],
    ids=["another name", "another edition"],
)
def test_a_page_that_tells_of_several_events_does_not_make_them_one(a, b):
    assert not is_same_event(a, b, "中央図書館", "中央図書館", same_page=True)
