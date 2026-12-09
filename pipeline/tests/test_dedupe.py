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
