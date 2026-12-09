import pytest

from tsukuba_pipeline.dedupe import is_duplicate_candidate, name_similarity, normalize_name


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
