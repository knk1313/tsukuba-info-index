import re
import unicodedata
from typing import Literal

TitleStatus = Literal["cancelled", "postponed"]

_WORD = "(?P<word>中止|延期)"
_DECIDED = "(?:しました|します|いたしました|いたします|[とに]なりました|[とに]なります)"
_BRACKET = re.compile(
    rf"[【\[(〔〈《]\s*(?:本イベントは|開催)?{_WORD}(?:です|{_DECIDED}|のお知らせ)?[。!]?\s*[】\])〕〉》]"
)
_NOTE = re.compile(rf"※\s*(?:開催)?{_WORD}{_DECIDED}?[。!]?(?=$|[\s【\[(])")
_SENTENCE = re.compile(
    rf"^(?P<subject>.+?)(?:(?:は|が|の?開催を)(?:[^\s、。]{{1,12}}のため、?)?|\s){_WORD}{_DECIDED}[。!]?$"
)
_CONDITION = re.compile("場合|[雨雪荒]天|悪天候|警報|雨時")
_PART = re.compile("(?:[大強小]雨|[大積降]雪|強風|台風|[時際日回部]|とき)に?$")


def _whole_sentence(title: str) -> re.Match[str] | None:
    sentence = _SENTENCE.match(title)
    if sentence is None or _CONDITION.search(sentence["subject"]) or _PART.search(sentence["subject"]):
        return None
    return sentence


def _marks(title: str) -> list[re.Match[str]]:
    sentence = _whole_sentence(title)
    return [*_BRACKET.finditer(title), *_NOTE.finditer(title), *([sentence] if sentence else [])]


def status_in_title(title: str) -> TitleStatus | None:
    words = {mark["word"] for mark in _marks(unicodedata.normalize("NFKC", title))}
    if "中止" in words:
        return "cancelled"
    return "postponed" if words else None


def without_status(title: str) -> str:
    plain = unicodedata.normalize("NFKC", title)
    if not _marks(plain):
        return title
    if sentence := _whole_sentence(plain):
        plain = sentence["subject"]
    return " ".join(_NOTE.sub(" ", _BRACKET.sub(" ", plain)).split()) or title
