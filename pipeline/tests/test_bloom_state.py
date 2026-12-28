import pytest

from tsukuba_pipeline.bloom_state import state_in_cell, state_of, states_by_kind


@pytest.mark.parametrize(
    ("cell", "stage", "words"),
    [
        ("つぼみ", "bud", "つぼみ"),
        ("咲き始め", "opening", "咲き始め"),
        ("3分咲き", "opening", "3分咲き"),
        ("5分咲き", "peak", "5分咲き"),
        ("満開", "peak", "満開"),
        ("見頃", "peak", "見ごろ"),
        ("満開過ぎ", "falling", "散り始め"),
        ("散り始め", "falling", "散り始め"),
        ("見頃すぎ", "over", "終わり"),
        ("終わり", "over", "終わり"),
        ("咲き始め一部見頃", "opening", "咲き始め"),
        ("散り始め 一部見頃", "falling", "散り始め"),
    ],
)
def test_turns_a_cell_or_a_caption_into_a_stage_of_the_map_by_its_main_state(cell, stage, words):
    assert state_in_cell(cell) == (stage, words)


@pytest.mark.parametrize(
    "cell", ["", "-", "未開花", "開花前", "開花なし", "満開間近", "葉桜混じり", "一部満開", "満開 一部のみ"]
)
def test_leaves_a_cell_with_any_other_word_empty_instead_of_guessing(cell):
    assert state_in_cell(cell) is None


@pytest.mark.parametrize(
    ("text", "stage", "words"),
    [
        ("六分咲きとなりました", "peak", "6分咲き"),
        ("三分から五分咲きほどになりました", "opening", "3〜5分咲き"),
        ("ほとんどの木で満開です！", "peak", "満開"),
        ("新たに複数の木で開花を確認しました", "opening", "開花"),
        ("つぼみがどんどん膨らんできています", "bud", "つぼみ"),
        ("葉が目立つようになってきました", "falling", "葉が目立つ"),
        ("すっかり葉桜になりました", "over", "葉桜"),
        ("見頃は過ぎました", "over", "終わり"),
    ],
)
def test_reads_the_plain_statements_that_cities_write_in_headings(text, stage, words):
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
        "満開間近です",
        "満開目前",
        "4月2日に満開になる予定です",
        "見頃は今週末です",
        "見頃はこれからです",
        "満開に向けて咲き進んでいます",
        "満開を迎えつつあります",
        "週末には満開になるでしょう",
        "まだ咲いていません",
        "昨年は4月5日に満開でした",
        "満開でした",
        "まもなく、満開です",
        "週末には、満開です",
        "先週、満開になりました",
        "開花状況をお知らせします",
    ],
)
def test_never_shows_a_forecast_a_denial_or_an_earlier_state_as_the_state_now(text):
    assert state_of(text) is None


@pytest.mark.parametrize(
    "text",
    [
        "日陰の木が満開になりました",
        "陽当たりのいいところでは八分咲きです",
        "一部の木では満開です",
        "一部の木では、満開です",
        "日陰の木が、満開になりました",
        "菜の花は、満開です",
        "1本だけ満開です",
        "数本が満開です",
        "南側は満開です",
    ],
)
def test_leaves_out_what_holds_for_only_some_of_the_trees_so_the_last_state_of_the_whole_place_stays(text):
    assert state_of(text) is None


def test_takes_full_bloom_back_when_the_same_report_goes_on_in_words_that_cannot_be_read():
    assert state_of("満開です。満開は過ぎつつあります") is None
    assert states_by_kind("ソメイヨシノは満開ですが、強風でかなり散ってしまった木が多いです") == {}


SOMEI = ("sakura", "ソメイヨシノ")
WEEPING = ("sakura", "枝垂れ桜")


def test_keeps_the_kinds_of_tree_at_one_park_apart():
    text = "枝垂桜が満開です。ソメイヨシノの蕾は色づいてきました。\n梅の花が咲き始めました。"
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


@pytest.mark.parametrize(
    "text",
    [
        "ソメイヨシノは満開になりました。現在は葉桜です",
        "ソメイヨシノは満開です。見頃は過ぎました",
        "ソメイヨシノは満開です。\n桜は散り始めています",
    ],
)
def test_takes_full_bloom_back_when_a_later_sentence_says_that_unnamed_trees_are_past_it(text):
    assert states_by_kind(text) == {}


@pytest.mark.parametrize("before", ["隣の公園の", "入口の", "昨日の", "3月30日の", "来年の", "早咲きの", "まもなく、"])
def test_reads_a_tree_with_words_before_it_only_when_they_mean_the_whole_park_or_its_rest_house(before):
    assert states_by_kind(f"{before}ソメイヨシノは満開です") == {}
    assert SOMEI in states_by_kind("公園各所でソメイヨシノは満開です")


def test_reads_a_long_run_of_the_same_word_without_stalling():
    assert state_of("まだ" * 5000 + "x") is None


@pytest.mark.parametrize("text", ["蝋梅が満開です", "黄梅が見頃です", "ロウバイが満開です"])
def test_never_takes_a_shrub_with_plum_in_its_name_for_a_plum_tree(text):
    assert states_by_kind(text) == {}


def test_never_gives_the_state_of_one_kind_to_another_kind_in_the_same_sentence():
    assert states_by_kind("河津桜は満開ですがソメイヨシノはまだ蕾です") == {
        ("sakura", "河津桜"): ("peak", "満開"),
        SOMEI: ("bud", "つぼみ"),
    }
    assert ("ume", "白梅") not in states_by_kind("紅梅は満開で白梅はつぼみです")


def test_never_takes_a_forecast_at_the_end_of_a_sentence_for_the_state_now():
    assert states_by_kind("ソメイヨシノは咲き始め、数日で満開になります") == {SOMEI: ("opening", "咲き始め")}


@pytest.mark.parametrize("text", ["ソメイヨシノは散り、ツツジ満開", "ソメイヨシノは散り、満開の菜の花を楽しめます"])
def test_never_gives_a_cherry_tree_the_full_bloom_of_a_flower_named_without_a_particle(text):
    assert states_by_kind(text)[SOMEI].stage == "falling"


def test_does_not_carry_a_cherry_tree_over_to_another_flower_in_the_same_sentence():
    assert states_by_kind("ソメイヨシノは葉桜になり、菜の花が満開です") == {SOMEI: ("over", "葉桜")}


def test_says_nothing_when_only_a_spot_in_the_park_is_described():
    assert states_by_kind("遊具広場付近では紅梅が満開です") == {}
