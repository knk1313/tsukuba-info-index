import pytest

from tsukuba_pipeline.event_categories import category_from_city, classify_event, for_children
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
        ("令和9年春巡業「大相撲阿見・土浦場所」", "sports"),
        ("本郷JAZZコンサート2027", "music-culture"),
        ("新春お好み演芸会～ものまねショー～", "music-culture"),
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


def test_a_wrestling_song_is_music_and_not_a_match():
    assert classify_event("相撲甚句を聴く会") is None
    assert classify_event("相撲甚句コンサート") == "music-culture"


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


@pytest.mark.parametrize(
    "audiences",
    [
        ["市内児童生徒とその保護者及び市民"],
        ["町内在住の小・中学生", "保護者"],
        ["下妻市在住の小学生とその保護者"],
        ["小学校5・6年生の親子"],
        ["市内在住の年中・年長児"],
        ["未就学児"],
        ["市内在住の3歳から小学3年生までの子ども（保護者同伴必須）"],
        ["小学生 保護者同伴"],
        ["阿見町在住の生後1か月～就学前の子どもとその保護者"],
        ["小学生以上中学生以下"],
        ["小学生、保護者同伴"],
        ["3歳以上の未就学児とその保護者"],
        ["0歳以上3歳以下の子ども"],
        ["赤ちゃんとその保護者"],
        ["0歳児とその保護者"],
        ["小中高生"],
        ["小・中・高校生"],
        ["子ども1名と大人1名のペア"],
        ["小学生とその保護者 大人1名につき子ども2名まで"],
        ["年中児"],
        ["小学校低学年"],
    ],
)
def test_an_event_held_for_children_or_for_parents_with_them_is_for_children(audiences):
    assert for_children(audiences)
    assert classify_event("冬の催し", audiences) == "kids"


@pytest.mark.parametrize(
    "audiences",
    [
        [],
        ["市民"],
        ["未就学児はご入場いただけません"],
        ["小学生以下は入場できません"],
        ["お子様の入場はお断りします"],
        ["未就学児入場可"],
        ["5歳以上どなたでも"],
        ["5歳以上 （注記）小学3年生以下は保護者同伴"],
        ["小学3年生以上（小学生以下は保護者同伴） 募集人数50名"],
        ["小学生以上"],
        ["小さい子どもや大人"],
        ["どなたでもお気軽にお立ち寄りください。 お子様、小中高生の来場も大歓迎です。"],
        ["どなたでも", "小学生"],
        ["市内在住のかた（お子さん連れ可）"],
        ["市民 ※未就学児入場不可"],
        ["市民。未就学児はご遠慮ください"],
        ["市内在住・在学の高校生以上の学生"],
        ["認知症の方、そのご家族"],
        ["子ども会の指導者"],
        ["全国子ども安全共済加入者"],
        ["小学生以上 先着20名まで"],
        ["小学生以上60歳以下"],
        ["子どもから高齢者まで"],
        ["誰でも 小学生は無料"],
        ["年長以上"],
        ["年長児以上"],
        ["小学校区にお住まいの方"],
        ["小学校教諭"],
        ["生後91日以上の犬の飼い主"],
        ["市民 年中無休"],
        ["子どもの支援に関心のある方"],
        ["小学生（一般も可）"],
        ["小学生（大人の参加も可）"],
        ["小学生の部（ほかにも条件あり）"],
        ["中学生の保護者"],
        ["不登校の児童生徒の保護者"],
        ["小学生のお子さんをもつ保護者"],
    ],
)
def test_an_event_that_adults_attend_by_themselves_is_not_for_children_even_if_children_are_mentioned(audiences):
    assert not for_children(audiences)
    assert classify_event("季節を味わう紅茶時間", audiences) is None


def test_the_audience_wins_over_the_name_but_a_checkup_or_a_call_for_volunteers_is_still_not_an_event():
    assert classify_event("家族で楽しむ節分クッキング", ["小学生とその保護者"]) == "kids"
    assert classify_event("第42回美術作家展", ["どなたでも"]) == "exhibition-workshop"
    assert classify_event("3歳5か月児健康診査", ["満3歳5か月の幼児"]) is None
    assert classify_event("見守り塾 学生ボランティア募集", ["中学生"]) is None


def test_a_smartphone_is_the_same_topic_whether_its_name_is_shortened_or_not():
    assert classify_event("スマートフォン申告についての相談会") == classify_event("スマホ申告研修会") == "it-business"


@pytest.mark.parametrize(
    "name",
    [
        "コンサルからサッカークラブ経営へ。「自分らしく生きる、働く。」",
        "野球クラブ経営講座",
        "スポーツクラブ経営講演会",
        "テニスクラブ経営",
    ],
)
def test_a_talk_about_running_a_club_of_any_sport_is_a_talk_and_not_a_match(name):
    assert classify_event(name) == "exhibition-workshop"


@pytest.mark.parametrize("name", ["少年サッカークラブ体験会", "野球クラブ体験会", "スポーツクラブ見学会"])
def test_a_club_that_people_come_to_play_in_is_still_sports(name):
    assert classify_event(name) == "sports"


@pytest.mark.parametrize(
    "name",
    [
        "令和8年度男女共同参画推進講演会『子どもとジェンダーを考える～子育て・保育を見つめ直すヒント～』",
        "子育て講演会",
        "講演会「こどもの睡眠」",
    ],
)
def test_a_lecture_about_children_is_a_lecture_because_its_listeners_are_adults(name):
    assert classify_event(name) == "exhibition-workshop"


@pytest.mark.parametrize(
    "name",
    ["親子で聞く宇宙の講演会", "子ども向け講演会", "こどものための科学講演会", "キッズ講演会"],
)
def test_a_lecture_that_says_children_come_to_it_is_still_for_children(name):
    assert classify_event(name) == "kids"


@pytest.mark.parametrize(
    "name", ["子どもと楽しむ講演会", "こどもと一緒に聞く講演会", "子供とつくる講演会", "赤ちゃん講演会"]
)
def test_a_lecture_people_bring_their_children_or_babies_to_is_still_for_children(name):
    assert classify_event(name) == "kids"


@pytest.mark.parametrize(
    "name",
    [
        "こどもまつり 講演・工作",
        "子育てフェスタ（講演あり）",
        "絵本作家講演会&おはなし会",
        "絵本作家講演会＆おはなし会",
        "こども工作と講演の日",
        "子育てひろば 講演会",
    ],
)
def test_a_childrens_event_that_has_a_lecture_among_other_things_is_still_for_children(name):
    assert classify_event(name) == "kids"


def test_a_lecture_about_children_that_children_are_invited_to_follows_the_audience():
    assert classify_event("子育て講演会", ["小学生とその保護者"]) == "kids"


def test_a_performance_titled_as_a_festival_is_music_and_culture_but_a_festival_with_performances_stays_a_festival():
    assert classify_event("筑波大学応援部WINS単独公演「第十五回桐華祭」") == "music-culture"
    assert classify_event("桐華祭") == "festival"
    assert classify_event("秋まつり ステージ公演") == "festival"
    assert classify_event("公演「冬の旅」と門前の縁日祭") == "festival"


@pytest.mark.parametrize("name", ["第32回つくば体操フェスティバル", "市民スポーツフェスタ", "ヨガ祭"])
def test_a_festival_of_one_sport_is_sports(name):
    assert classify_event(name) == "sports"


def test_a_festival_that_only_has_a_sport_in_it_or_is_of_e_sports_stays_a_festival():
    assert classify_event("駅前フェスティバル ヨガ体験あり") == "festival"
    assert classify_event("体操とあそびのフェスティバル") == "festival"
    assert classify_event("eスポーツフェスティバル") == "festival"


def test_an_event_the_city_files_under_children_alone_is_for_children():
    assert category_from_city(["子ども・子育て"], "守谷おもちゃ病院") == "kids"
    assert category_from_city(["子ども・子育て", "文化・芸術"], "尺八クラブ") == "kids"


def test_the_childrens_label_of_the_city_wins_over_a_name_that_alone_would_be_a_lecture_for_adults():
    assert classify_event("子育て講演会") == "exhibition-workshop"
    assert category_from_city(["子ども・子育て"], "子育て講演会") == "kids"


def test_an_event_the_city_also_files_under_festivals_is_for_everyone_so_the_name_and_the_audience_come_first():
    labels = ["お祭り・催し", "子ども・子育て", "文化・芸術", "自然・環境"]
    assert category_from_city(labels, "令和8年度第4回SDGsもったいない市deお宝さがし") == "festival"
    assert category_from_city(labels, "親子夏まつり") == "kids"
    assert category_from_city(labels, "駅前コンサート") == "music-culture"
    assert category_from_city(labels, "駅前コンサート", ["小学生とその保護者"]) == "kids"


def test_an_event_under_both_labels_stays_for_children_when_neither_its_name_nor_its_audience_says_what_it_is():
    labels = ["お祭り・催し", "子ども・子育て"]
    assert category_from_city(labels, "冬の催し") == "kids"
    assert category_from_city(labels, "お宝さがし", ["どなたでも"]) == "kids"


def test_a_market_for_things_too_good_to_waste_is_a_festival_but_the_word_before_citizens_is_not_a_market():
    assert classify_event("SDGsもったいない市deお宝さがし") == "festival"
    assert classify_event("もったいない市民運動") is None
    assert classify_event("図書館でお宝さがし") is None


def test_festivals_without_the_childrens_label_and_notices_still_get_nothing_from_the_labels_of_the_city():
    assert category_from_city(["お祭り・催し"], "冬の催し") is None
    assert category_from_city(["お祭り・催し", "子ども・子育て"], "3歳5か月児健康診査") is None
