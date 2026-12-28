import re
import unicodedata
from typing import NamedTuple

from tsukuba_pipeline.records import BloomStage


class State(NamedTuple):
    stage: BloomStage
    words: str


KINDS: dict[str, tuple[str, str | None]] = {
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

_KIND = re.compile(
    "(" + "|".join(KINDS) + ")"
    r"(?=(?:の(?:大木|木|花びら|花|蕾|つぼみ|開花))?(?:[がはもとや・]|$)|[がはも、,・]|$)"
)
_SAME_TREE = re.compile("(?:ほとんど|まだ|すでに|既に|もう|今)*(?:花びら|花|葉桜|葉|蕾|つぼみ|見頃|見ごろ|満開)")
_NOT_THE_STATE_NOW = re.compile(
    "そう(?:で|だ|な)|でしょう|もうすぐ|まもなく|間もなく|もう少し|あと少し|近づ|近い|予想|見込|予報|かもしれ|楽しみ|頃には|"
    "ません|ない|まで(?!も)|昨年|去年|一昨年|前年|昨シーズン|例年[はな]|期待|待ち|はず|来週|週明け|見頃はまだ"
)
_ONLY_SOME_TREES = re.compile(
    "一部|日陰|日影|陽当たり|日当たり|日なた|ところ(?:で|も|では)|場所(?:で|も|では)|付近では|周辺では|木も|木では|枝では"
)
_BRACKETED_SOME = re.compile("一部.*")
_KANJI_DIGITS = {kanji: number for number, kanji in enumerate("一二三四五六七八九", start=1)}
_TENTHS = re.compile(r"(?:([1-9])分?(?:から|[~〜・-]))?([1-9])分咲き")
_BLOOMING_NOW = re.compile("開花(?!状況|情報|確認日|宣言|記録|時期)|咲いて")
FIRST_PEAK_TENTH = 5


def _plain(text: str) -> str:
    plain = re.sub(r"\s+", "", unicodedata.normalize("NFKC", text))
    return re.sub("([一二三四五六七八九])(?=分)", lambda m: str(_KANJI_DIGITS[m[1]]), plain)


def _stage_named_in(clause: str) -> State | None:
    if re.search("(?:見頃|見ごろ)[はをも]?(?:過ぎ|終)|(?:ほとんど|すっかり|全て|すべて).*散|^終わり", clause):
        return State("over", "終わり")
    if "葉桜" in clause and not re.search("葉桜に(?:なりつつ|なり始め|なりはじめ|変わりつつ|近)", clause):
        return State("over", "葉桜")
    if re.search("散り始|散りはじ|葉桜|満開を過ぎ|花びらが散|散って|花が散", clause):
        return State("falling", "散り始め")
    if "葉が目立" in clause:
        return State("falling", "葉が目立つ")
    if tenths := _TENTHS.search(clause):
        low = int(tenths[1] or tenths[2])
        words = f"{tenths[1]}〜{tenths[2]}分咲き" if tenths[1] else f"{tenths[2]}分咲き"
        return State("peak" if low >= FIRST_PEAK_TENTH else "opening", words)
    if "満開" in clause:
        return State("peak", "満開")
    if re.search("見頃|見ごろ", clause):
        return State("peak", "見ごろ")
    if re.search("(?:咲き|開花し|咲)(?:始|はじ)|少しずつ咲|ちらほら", clause):
        return State("opening", "咲き始め")
    if _BLOOMING_NOW.search(clause):
        return State("opening", "開花")
    if re.search("蕾|つぼみ", clause):
        return State("bud", "つぼみ")
    return None


def _clauses(text: str) -> list[list[str]]:
    sentences = re.split(r"[。!?！？\n]", text)
    return [[plain for part in re.split("[、,]", s) if (plain := _plain(part))] for s in sentences]


def _state_now(clause: str) -> State | None:
    if _NOT_THE_STATE_NOW.search(clause) or _ONLY_SOME_TREES.search(clause):
        return None
    return _stage_named_in(clause)


def _newer(known: State | None, state: State | None) -> State | None:
    return state if state and (known is None or known.stage != state.stage) else known


def state_of(text: str) -> State | None:
    now: State | None = None
    for clause in (clause for sentence in _clauses(text) for clause in sentence):
        now = _newer(now, _state_now(clause))
    return now


def state_in_brackets(text: str) -> State | None:
    return state_of(_BRACKETED_SOME.sub("", _plain(text)))


def _about_another_plant(clause: str) -> bool:
    subject = re.match(r"(.*?)[がはも]", clause)
    return subject is not None and not _SAME_TREE.fullmatch(subject[1])


def states_by_kind(text: str) -> dict[tuple[str, str | None], State]:
    found: dict[tuple[str, str | None], State] = {}
    for sentence in _clauses(text):
        subjects: list[tuple[str, str | None]] = []
        for clause in sentence:
            if named := [KINDS[match[1]] for match in _KIND.finditer(clause)]:
                subjects = named
            elif _about_another_plant(clause):
                subjects = []
            for subject in subjects:
                if state := _newer(found.get(subject), _state_now(clause)):
                    found[subject] = state
    return found
