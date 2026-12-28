import pytest

from tsukuba_pipeline.bloom_state import state_in_brackets, state_of, states_by_kind


@pytest.mark.parametrize(
    ("text", "stage", "words"),
    [
        ("つぼみ", "bud", "つぼみ"),
        ("咲き始め", "opening", "咲き始め"),
        ("3分咲き", "opening", "3分咲き"),
        ("5分咲き", "peak", "5分咲き"),
        ("六分咲きとなりました", "peak", "6分咲き"),
        ("三分から五分咲きほどです", "opening", "3〜5分咲き"),
        ("満開", "peak", "満開"),
        ("見頃です", "peak", "見ごろ"),
        ("散り始め", "falling", "散り始め"),
        ("葉が目立ってきました", "falling", "葉が目立つ"),
        ("葉桜になりました", "over", "葉桜"),
        ("終わり", "over", "終わり"),
        ("見頃は過ぎました", "over", "終わり"),
    ],
)
def test_turns_the_words_of_a_city_into_one_of_the_five_stages_of_the_map_and_a_short_word_of_our_own(
    text, stage, words
):
    assert state_of(text) == (stage, words)


def test_takes_the_later_state_when_a_heading_names_two_since_falling_petals_matter_more_than_the_full_bloom_before():
    assert state_of("満開ですが、花が散り始めています").stage == "falling"


def test_keeps_full_bloom_when_the_same_report_goes_on_to_call_it_the_best_time_to_see_them():
    assert state_of("満開となっており、見頃を迎えています").words == "満開"


@pytest.mark.parametrize(
    "text",
    [
        "まもなく見頃を迎えそうです",
        "満開までもう少しです",
        "もうすぐ満開です",
        "週末には満開になるでしょう",
        "まだ咲いていません",
        "昨年は4月5日に満開でした",
        "開花状況をお知らせします",
    ],
)
def test_never_shows_a_forecast_a_denial_or_an_earlier_year_as_the_state_now(text):
    assert state_of(text) is None


@pytest.mark.parametrize(
    "text", ["日陰の木が満開になりました", "陽当たりのいいところでは八分咲きです", "一部の木では満開です"]
)
def test_leaves_out_what_holds_for_only_some_of_the_trees_so_the_last_state_of_the_whole_place_stays(text):
    assert state_of(text) is None


def test_reads_the_main_state_of_a_photo_caption_and_drops_the_part_about_some_trees():
    assert state_in_brackets("咲き始め一部見頃") == ("opening", "咲き始め")
    assert state_in_brackets("散り始め 一部見頃") == ("falling", "散り始め")


SOMEI = ("sakura", "ソメイヨシノ")
WEEPING = ("sakura", "枝垂れ桜")


def test_keeps_the_kinds_of_tree_at_one_park_apart():
    text = "池の枝垂桜が満開です。ソメイヨシノの蕾は色づいてきました。\n梅の花が咲き始めました。"
    assert states_by_kind(text) == {
        WEEPING: ("peak", "満開"),
        SOMEI: ("bud", "つぼみ"),
        ("ume", None): ("opening", "咲き始め"),
    }


def test_gives_one_state_to_two_kinds_named_together():
    assert set(states_by_kind("枝垂れ桜とソメイヨシノが満開です")) == {SOMEI, WEEPING}


def test_reads_the_rest_of_a_sentence_about_the_flowers_of_the_same_tree():
    assert states_by_kind("ソメイヨシノは、ほとんど花が散り見頃は過ぎました")[SOMEI].stage == "over"
    assert states_by_kind("八重桜はきれいに咲いていて、まだまだ見頃です")[("sakura", "八重桜")].words == "見ごろ"


@pytest.mark.parametrize(
    "text",
    [
        "チューリップが満開です",
        "藤やツツジが満開です",
        "枝垂桜の下でチューリップが満開です",
        "紫陽花の花が咲き始めました",
        "満開の桜が見頃です",
    ],
)
def test_never_takes_the_state_of_another_flower_or_of_an_unnamed_tree_for_that_of_a_cherry_tree(text):
    assert states_by_kind(text) == {}


def test_does_not_carry_a_cherry_tree_over_to_another_flower_in_the_same_sentence():
    assert states_by_kind("ソメイヨシノは葉桜になり、菜の花が満開です") == {SOMEI: ("over", "葉桜")}


def test_says_nothing_when_only_a_spot_in_the_park_is_described():
    assert states_by_kind("遊具広場付近では紅梅が満開です") == {}
