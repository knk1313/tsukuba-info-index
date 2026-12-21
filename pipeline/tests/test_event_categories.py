import pytest

from tsukuba_pipeline.event_categories import classify_event
from tsukuba_pipeline.reconcile import plan_update


@pytest.mark.parametrize(
    ("name", "category"),
    [
        ("おはなし会", "kids"),
        ("親子クッキング 可愛いぶたさん肉まん", "kids"),
        ("人形劇団プーク「三匹のやぎのがらがらどん」", "kids"),
        ("はじめての生成AI講座～暮らしに役立つ使い方を3回で身につけよう！～", "it-business"),
        ("令和8年度「元気いばらき就職フェア in 土浦」開催のご案内", "it-business"),
        ("確定申告をスマホでやってみよう！", "it-business"),
        ("令和8年度つちうらクローバーフェスティバルを開催します！", "festival"),
        ("冬の駅前忘年会2026 背徳グルメフェス", "festival"),
        ("みんなのほっと！ 駅前イルミネーション2026", "festival"),
        ("第43回 守谷ハーフマラソン", "sports"),
        ("コミュニティスポーツ体験講座～モルック＆カーレット～", "sports"),
        ("本郷JAZZコンサート2027", "music-culture"),
        ("第19回つくばで第九", "music-culture"),
        ("新春DVD鑑賞会", "music-culture"),
        ("第42回守谷市美術作家展", "exhibition-workshop"),
        ("茅刈りワークショップin学園の森【1月10日・11日・16日】", "exhibition-workshop"),
        ("市民大学東京大学EMP特別講座「原子を見る」", "exhibition-workshop"),
        ("令和9年守谷市二十歳の記念式典（旧・成人式）", "community"),
        ("街頭献血（ジョイフル本田守谷店）", "community"),
        ("市長と話そう！タウンミーティング", "community"),
    ],
)
def test_an_event_is_put_in_the_category_its_name_points_to(name, category):
    assert classify_event(name) == category


def test_a_name_for_children_wins_over_what_the_event_does_so_family_events_are_found_under_children():
    assert classify_event("親子で楽しむプログラミング教室") == "kids"
    assert classify_event("こどもスポーツフェスティバル") == "kids"


def test_a_name_that_points_nowhere_gets_no_category_rather_than_a_guess():
    assert classify_event("季節を味わう紅茶時間～美味しい淹れ方と楽しみ方～冬の紅茶") is None
    assert classify_event("") is None


def test_a_library_is_not_taken_for_a_live_show():
    assert classify_event("ライブラリーツアー") is None
    assert classify_event("新春ライブ") == "music-culture"


@pytest.mark.parametrize(
    "name",
    [
        "フードドライブ",
        "葬祭説明会のご案内",
        "祭礼に伴う通行止め",
        "発展途上国支援バザー",
        "展望台ライトアップ",
        "クラスター対策のお願い",
        "市民交流センターの利用について",
        "ごみ袋の無料配布",
    ],
)
def test_a_word_inside_another_word_does_not_give_a_category(name):
    assert classify_event(name) is None


@pytest.mark.parametrize(
    "name",
    [
        "1歳6か月児健康診査",
        "児童手当現況届の受付",
        "市民税・県民税の申告相談",
        "パブリックコメント募集",
        "子どもの学び 見守り塾 学生ボランティア募集",
        "民生委員児童委員協議会 定例会",
    ],
)
def test_procedures_notices_and_recruitment_get_no_category_even_when_a_word_in_them_would_match(name):
    assert classify_event(name) is None


def test_e_sports_is_not_filed_under_sports_and_more_sports_are_known():
    assert classify_event("eスポーツ体験会") == "exhibition-workshop"
    assert classify_event("市民卓球大会") == "sports"


def test_letters_match_whatever_their_case():
    assert classify_event("MUSIC FESTA") == "music-culture"
    assert classify_event("jazz night") == "music-culture"


def test_wide_and_narrow_letters_are_read_the_same():
    assert classify_event("本郷ＪＡＺＺコンサート") == "music-culture"
    assert classify_event("生成ＡＩ講座") == "it-business"


def test_a_source_that_gives_no_category_does_not_erase_the_one_an_event_already_has():
    plan = plan_update(
        {"category_slug": "kids", "name": "おはなし会"}, {"category_slug": None, "name": "おはなし会"}, {}
    )
    assert plan.unchanged


def test_a_source_that_gives_a_category_still_replaces_the_stored_one_unless_a_human_set_it():
    plan = plan_update({"category_slug": "kids"}, {"category_slug": "sports"}, {})
    assert plan.updates == {"category_slug": "sports"}
    kept = plan_update({"category_slug": "kids"}, {"category_slug": "sports"}, {"category_slug": {"by": "human"}})
    assert kept.updates == {} and len(kept.human_conflicts) == 1
