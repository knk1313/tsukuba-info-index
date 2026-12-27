import re
import unicodedata
from typing import Literal

TitleStatus = Literal["cancelled", "postponed"]

_DECIDED = "(?:しました|します|いたしました|いたします|[とに]なりました|[とに]なります)"
_BRACKET = rf"[【\[(〔〈《]\s*(?:本イベントは|開催)?(?:中止|延期)(?:です|{_DECIDED}|のお知らせ)?[。!]?\s*[】\])〕〉》]"
_NOTE = rf"※\s*(?:開催)?(?:中止|延期){_DECIDED}?[。!]?(?=$|[\s【\[(])"
_MARKS = rf"(?:(?:{_BRACKET}|{_NOTE})\s*)"
_MARKED = re.compile(rf"(?P<first>{_MARKS}*)(?P<name>.*?)\s*(?P<last>{_MARKS}*)")
_CONDITION_OR_PART = re.compile("場合|[雨雪荒]天|悪天候|警報|雨時|一部|のみ|だけ")
_SEVERAL_WORDS = re.compile(r"[\s、。・,/&+:|()\[\]【】〔〕〈〉《》「」『』]")
_ENDS_WITH_A_PART = re.compile(r"\d\D{0,2}$|(?:[時際日回部目]|午前|午後|夜間|会場|受付|募集|申込み?)$")
_ANOTHER_TIME = re.compile("前回|昨年|前年")
_TAKES_THE_MARK_UP = re.compile("[→⇒]|し(?:た|ました)|に(?:な|よ|つ)|では|分の|(?:.*[はをに]|.*[→⇒】])開催")


def _split(title: str) -> tuple[str, str]:
    match = _MARKED.fullmatch(title)
    if match is None or _CONDITION_OR_PART.search(match["name"]):
        return title, ""
    name, last = match["name"], match["last"]
    if last and any(sign.search(name) for sign in (_SEVERAL_WORDS, _ENDS_WITH_A_PART, _ANOTHER_TIME)):
        return title, ""
    if match["first"] and _TAKES_THE_MARK_UP.match(name):
        return title, ""
    return name, match["first"] + last


def status_in_title(title: str) -> TitleStatus | None:
    _, marks = _split(unicodedata.normalize("NFKC", title).strip())
    if "中止" in marks:
        return "cancelled"
    return "postponed" if marks else None


def without_status(title: str) -> str:
    name, marks = _split(unicodedata.normalize("NFKC", title).strip())
    return name if name and marks else title
