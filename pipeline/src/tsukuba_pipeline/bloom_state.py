import re
import unicodedata
from typing import NamedTuple

from tsukuba_pipeline.records import BloomStage


class State(NamedTuple):
    stage: BloomStage
    words: str


Kind = tuple[str, str | None]

KINDS: dict[str, Kind] = {
    "ソメイヨシノ": ("sakura", "ソメイヨシノ"),
    "枝垂れ桜": ("sakura", "枝垂れ桜"),
    "枝垂桜": ("sakura", "枝垂れ桜"),
    "しだれ桜": ("sakura", "枝垂れ桜"),
    "シダレザクラ": ("sakura", "枝垂れ桜"),
    "河津桜": ("sakura", "河津桜"),
    "八重桜": ("sakura", "八重桜"),
    "白梅": ("ume", "白梅"),
    "紅梅": ("ume", "紅梅"),
    "梅": ("ume", None),
}
FIRST_PEAK_TENTH = 5

_KIND = "(?:" + "|".join(KINDS) + ")"
_NAMED = re.compile(rf"(?<![蝋黄]){_KIND}")
_TENTHS = "(?:(?P<low>[1-9])分?(?:から|[~〜・-]))?(?P<high>[1-9])分咲き(?:程度|ほど|くらい)?"
_IS_NOW = (
    "(?:です(?:が|よ)?|で|(?:に|と)(?:なりました|なっています|なっており(?:ます)?|なり)|"
    "を?迎え(?:ました|ています|ております)?)"
)
_BEST = "(?:見頃|見ごろ)"
_CAME = "(?:きました|きています|います)"

_PREDICATES: tuple[tuple[str, BloomStage, str], ...] = tuple(
    (pattern, stage, words)
    for pattern, stage, words in (
        (f"満開(?:で{_BEST}|の{_BEST})?{_IS_NOW}", "peak", "満開"),
        (f"{_BEST}(?:{_IS_NOW}|が続いています)", "peak", "見ごろ"),
        ("散り始め(?:ました|ています|ております|です)?", "falling", "散り始め"),
        (f"散って(?:しまい(?:ました)?|{_CAME})|散り(?:ました)?", "falling", "散り始め"),
        (f"葉が目立(?:つようになりました|つようになって{_CAME}|って{_CAME})", "falling", "葉が目立つ"),
        (f"葉桜(?:{_IS_NOW}|(?:が|も)目立つようになりました)", "over", "葉桜"),
        (
            f"(?:ほとんど花が散り|葉が目立つようになり)?{_BEST}(?:は|を|も|が)?"
            "(?:過ぎ|すぎ|終え|終わり)(?:てしまい|てい)?(?:ました|ます)?",
            "over",
            "終わり",
        ),
        (
            "(?:咲き|開花し|咲き?)(?:始|はじ)め(?:ました|ています|ております)?|少しずつ咲いてきています",
            "opening",
            "咲き始め",
        ),
        (
            "開花(?:し(?:ました|ています|ております)?|中です|を確認しました|が始まりました)|"
            "咲いて(?:います|おります|いて)|咲きました",
            "opening",
            "開花",
        ),
        (f"(?:蕾|つぼみ)(?:です|が膨らんで{_CAME})", "bud", "つぼみ"),
        (
            f"(?:蕾|つぼみ)(?:が|は|も)(?:[^。]*?)(?:膨らんで|色づいて){_CAME}|(?:蕾|つぼみ)(?:が|は|も).{{0,8}}色づき",
            "bud",
            "つぼみ",
        ),
    )
)
_CELLS: tuple[tuple[str, BloomStage, str], ...] = (
    ("つぼみ|蕾", "bud", "つぼみ"),
    ("咲き始め", "opening", "咲き始め"),
    ("開花", "opening", "開花"),
    ("(?:ほぼ)?満開", "peak", "満開"),
    (_BEST, "peak", "見ごろ"),
    ("散り始め|満開(?:過ぎ|すぎ)", "falling", "散り始め"),
    ("葉桜", "over", "葉桜"),
    (f"終わり|{_BEST}(?:過ぎ|すぎ|終了)", "over", "終わり"),
)

_ADVERBS = (
    "(?:公園内?各所で|園内各所で|各所で|ほぼ|ほとんどの木で|全体的に|すっかり|まだ|今が|いま|ただいま|現在|もう|"
    "きれいに|綺麗に|美しく|続々と|少しずつ|だいぶ|ちょうど|早くも|ついに|いよいよ|ようやく|見事に|どんどん|一斉に|"
    "例年より早く|一輪の|新たに|複数の木で|(?:花びら|花)(?:が|は|も))*"
)
_WHERE = "(?:公園内?各所[でのに]|園内各所[でのに]|各所[でのに]|公園内の|園内の|レストハウス水郷[^はがも]{0,3}の)?"
_SUBJECT = re.compile(
    rf"{_WHERE}(?P<kinds>{_KIND}(?:(?:と|や|・){_KIND})*)"
    r"(?:(?:の(?:大木|木|花びら|花))?(?:が|は|も)|の(?=蕾|つぼみ))"
)
_BLOOM_WORD = re.compile("咲|満開|見頃|見ごろ|開花|散|葉|蕾|つぼみ|終|過ぎ|すぎ")
_FADING = re.compile("葉桜|散|過ぎ|すぎ|終")
_MAIN_STATE_AND_SOME = re.compile("一部(?:見頃|見ごろ|満開|咲き始め|散り始め|葉桜)$")
_ONLY_SOME_TREES = re.compile(
    "一部|日陰|日影|陽当たり|日当たり|日なた|付近|周辺|[東西南北]側|だけ|のみ|[0-9一二三四五六七八九十数]本|"
    "昨年|去年|前年|昨シーズン|明日|来週|週末"
)
_KANJI_DIGITS = {kanji: number for number, kanji in enumerate("一二三四五六七八九", start=1)}


def _plain(text: str) -> str:
    plain = re.sub(r"\s+", "", unicodedata.normalize("NFKC", text))
    return re.sub("([一二三四五六七八九])(?=分)", lambda m: str(_KANJI_DIGITS[m[1]]), plain)


def _tenths(found: re.Match[str]) -> State:
    low = int(found["low"] or found["high"])
    words = f"{found['low']}〜{found['high']}分咲き" if found["low"] else f"{found['high']}分咲き"
    return State("peak" if low >= FIRST_PEAK_TENTH else "opening", words)


def state_in_cell(text: str) -> State | None:
    plain = _MAIN_STATE_AND_SOME.sub("", _plain(text))
    if found := re.fullmatch(_TENTHS, plain):
        return _tenths(found)
    return next((State(stage, words) for pattern, stage, words in _CELLS if re.fullmatch(pattern, plain)), None)


def _state_told_by(predicate: str) -> State | None:
    if _ONLY_SOME_TREES.search(predicate):
        return None
    if found := re.fullmatch(_ADVERBS + _TENTHS + _IS_NOW, predicate):
        return _tenths(found)
    matches = (
        State(stage, words)
        for pattern, stage, words in _PREDICATES
        if re.fullmatch(f"{_ADVERBS}(?:{pattern})", predicate)
    )
    return next(matches, None)


def _sentences(text: str) -> list[list[str]]:
    sentences = re.split(r"[。!?！？\n]", text)
    return [
        [plain for part in re.split("[、,]|(?<=ですが)|(?<=ますが)", s) if (plain := _plain(part))] for s in sentences
    ]


def _add(found: dict[Kind | None, State], kind: Kind | None, clause: str, state: State | None) -> None:
    known = found.get(kind)
    if state:
        if known is None or known.stage != state.stage:
            found[kind] = state
    elif known and known.stage == "peak" and _BLOOM_WORD.search(clause):
        del found[kind]


def _unless_hedged(state: State | None, hedged: bool) -> State | None:
    return None if state and state.stage == "peak" and hedged else state


def state_of(text: str) -> State | None:
    found: dict[Kind | None, State] = {}
    for sentence in _sentences(text):
        hedged = False
        for clause in sentence:
            state = _unless_hedged(_state_told_by(clause), hedged)
            _add(found, None, clause, state)
            hedged = hedged or state is None
    return found.get(None)


def states_by_kind(text: str) -> dict[Kind, State]:
    found: dict[Kind | None, State] = {}
    for sentence in _sentences(text):
        subjects: list[Kind] = []
        hedged = False
        for clause in sentence:
            subject = None if _ONLY_SOME_TREES.search(clause) else _SUBJECT.match(clause)
            only_names_the_tree = subject is not None and subject.end() == len(clause)
            if subject:
                subjects = [KINDS[name] for name in re.findall(_KIND, subject["kinds"])]
                state = _state_told_by(clause[subject.end() :])
            elif named := _NAMED.findall(clause):
                subjects, state = [KINDS[name] for name in named], None
            else:
                state = _state_told_by(clause)
            state = _unless_hedged(state, hedged)
            fading_trees_without_a_name = not subjects and _FADING.search(clause)
            for kind in list(found) if fading_trees_without_a_name else subjects:
                _add(found, kind, clause, None if fading_trees_without_a_name else state)
            if state is None and not only_names_the_tree:
                subjects, hedged = [], True
    return {kind: state for kind, state in found.items() if kind}
