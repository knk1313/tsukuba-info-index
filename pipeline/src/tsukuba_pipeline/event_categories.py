import re
import unicodedata
from collections.abc import Sequence

NOT_AN_EVENT = re.compile(
    "健康診査|健診|予防接種|手当|現況届|交通規制|休館|パブリックコメント|協議会|"
    "ボランティア募集|入居者募集|指導員募集|職員募集|申告相談"
)

RULES: tuple[tuple[str, re.Pattern[str]], ...] = tuple(
    (slug, re.compile(pattern, re.IGNORECASE))
    for slug, pattern in (
        (
            "kids",
            "赤ちゃん|親子|子ども|こども|子供|乳児|幼児|園児|キッズ|児童館|おはなし|絵本|人形劇|離乳食|パパママ|おもちゃ|子育て",
        ),
        (
            "it-business",
            "生成AI|プログラミング|パソコン|スマホ|スマートフォン|就職|起業|創業|ビジネス|スタートアップ|startup",
        ),
        ("festival", "(?<![葬司])祭(?!礼)|まつり|フェス|マルシェ|イルミネーション|花火|縁日|盆踊"),
        (
            "sports",
            "(?<!e)スポーツ|マラソン|ランニング|ウォーキング|体操|ヨガ|ピラティス|サッカー|野球|テニス|卓球|"
            "バスケットボール|バレーボール|水泳|モルック",
        ),
        (
            "music-culture",
            "コンサート|演奏|音楽|(?<!ド)ライブ(?!ラリ)|合唱|第九|jazz|ジャズ|うたごえ|歌|寄席|落語|上映|映画|"
            "鑑賞会|劇|舞台|尺八|筝|踊り|ダンス|music",
        ),
        (
            "exhibition-workshop",
            "(?<![発進])展(?!望)|ワークショップ|教室|講座|体験|講演|クッキング|セミナー|アカデミー|"
            "プログラム|クラス(?!ター|メイト)|研修",
        ),
        (
            "community",
            "式典|二十歳|成人式|つどい|交流会|カフェ|サロン|報告会|ミーティング|譲渡会|献血|相談|婚活|恋活|結婚|出初式",
        ),
    )
)


def category_from_city(labels: Sequence[str], name: str) -> str | None:
    if "子ども・子育て" in labels and not NOT_AN_EVENT.search(unicodedata.normalize("NFKC", name)):
        return "kids"
    return None


CHILDREN = re.compile(
    "乳児|乳幼児|幼児|園児|児童|未就学|就学前|小学|小・?中学|中学生|年中|年長|子ども|こども|子供|お子|親子|生後"
)
FOR_ADULTS_TOO = re.compile("どなた|大人|成人|一般|歳以上|高校生以上|指導者|支援者|加入者")
OPEN_ENDED = re.compile("(生|学年|年)以上(?!.*(以下|まで))")
SIDE_NOTE = re.compile("同伴|不可|遠慮|除く|歓迎|連れ|募集人数")


def for_children(audiences: Sequence[str]) -> bool:
    text = re.sub(r"\(.*?\)", " ", unicodedata.normalize("NFKC", " ".join(audiences)))
    text = " ".join(part for part in re.split(r"[\s。※]+", text) if not SIDE_NOTE.search(part))
    if FOR_ADULTS_TOO.search(text) or OPEN_ENDED.search(text):
        return False
    return bool(CHILDREN.search(text))


def classify_event(name: str, audiences: Sequence[str] = ()) -> str | None:
    plain = unicodedata.normalize("NFKC", name)
    if NOT_AN_EVENT.search(plain):
        return None
    if for_children(audiences):
        return "kids"
    for slug, pattern in RULES:
        if pattern.search(plain):
            return slug
    return None
