import json
import logging
import re
import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass, field
from importlib.resources import files
from typing import Protocol

from pydantic import BaseModel, ConfigDict

from tsukuba_pipeline.extract_ai import (
    MAX_OUTPUT_TOKENS,
    AIBudget,
    EvidencedText,
    ExtractionFailed,
    RefusedError,
    normalize,
)
from tsukuba_pipeline.records import EventRecord

log = logging.getLogger(__name__)

SUMMARY_MODEL = "claude-haiku-5-5"
SUMMARY_PROMPT_VERSION = "summary-event-v2"
MAX_SENTENCE_CHARS = 100
MAX_COMMAS = 3

BANNED_PHRASES = (
    "ぜひ",
    "おすすめ",
    "お勧め",
    "楽しめ",
    "注目",
    "魅力",
    "見逃せ",
    "充実",
    "大人気",
    "話題の",
    "特別な",
    "様々",
    "多彩",
    "豊富",
    "賑わ",
    "彩る",
    "彩ら",
    "彩り",
    "交流を深",
    "思い出に残",
    "心に響",
    "気軽に",
    "寄り添",
    "誘う",
)
STYLE_PATTERNS = tuple(
    re.compile(pattern)
    for pattern in (
        "ではなく",
        "じゃなく",
        "を行[いうえっ]",
        "を実施",
        "ことができ",
        "でしょう",
        "思われ",
        "ようです",
        "かもしれ",
    )
)
KANJI_RUN = re.compile(r"[一-鿿々〆]{7,}")
MARKUP = re.compile(r"[*#`>|]")
DIGITS = re.compile(r"\d+")
OPEN_TO_ALL = re.compile(r"どなた|だれでも|誰でも")
KEPT_OUT = re.compile(r"不可|遠慮|断り|できません")
CLAUSE_END = re.compile(r"[\s。(){}\[\]【】「」※:]+")
FEE_LABEL = re.compile(r"(?:料金|参加費|参加料|入場料|受講料|観覧料|費用)$")
COME_IN = r"(?:ご|お)?(?:入場|入館|観覧|鑑賞|来場)"
NOT_AN_AUDIENCE = re.compile(
    rf"対象外|も{COME_IN}|も(?:ご)?参加|[はの]{COME_IN}.*(?:不可|できません|遠慮|控え|断り|無料)"
    r"|(?:児|以下|未満)(?:入場)?(?:可|不可|無料|0円|半額|割引)"
    r"|(?:は|なら).*(?:無料|0円|半額|割引|膝|ひざ|同伴|不可|遠慮|断り)"
    r"|楽しみ(?:いただ|頂|くだ|下)|楽しめます|大歓迎|おすすめ|お勧め"
    r"|(?:興味|関心).*は.*(?:是非|ぜひ|気軽)"
)


def _read_prompt(name: str) -> str:
    return (files("tsukuba_pipeline") / "prompts" / name).read_text(encoding="utf-8")


SYSTEM_PROMPT = _read_prompt(f"{SUMMARY_PROMPT_VERSION}.md") + "\n" + _read_prompt("summary-ja-rules.md")


class SummarySentence(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str
    evidence: str


class EventSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sentences: list[SummarySentence]
    audiences: list[EvidencedText]


class SummaryModel(Protocol):
    model: str

    def summarize(self, page_text: str, page_url: str, facts: dict) -> EventSummary: ...


@dataclass
class VerifiedSummary:
    text: str | None
    audiences: list[str] = field(default_factory=list)
    audience_evidence: list[str] = field(default_factory=list)
    flags: list[str] = field(default_factory=list)
    evidence: str | None = None
    draft: str | None = None


def _mask(text: str, names: Iterable[str], placeholder: str) -> str:
    for name in sorted({n for n in names if n}, key=len, reverse=True):
        text = text.replace(name, placeholder)
    return text


def _style_violation(text: str) -> bool:
    return (
        len(text) > MAX_SENTENCE_CHARS
        or text.count("、") > MAX_COMMAS
        or any(phrase in text for phrase in BANNED_PHRASES)
        or any(pattern.search(text) for pattern in STYLE_PATTERNS)
        or bool(KANJI_RUN.search(text))
        or bool(MARKUP.search(text))
    )


def _limits_who_may_come(value: str, evidence: str) -> bool:
    if OPEN_TO_ALL.search(value) or KEPT_OUT.search(value):
        return True
    clauses = [clause for clause in CLAUSE_END.split(unicodedata.normalize("NFKC", evidence)) if clause]
    first = next((clause for clause in clauses if not FEE_LABEL.search(clause)), "")
    return not NOT_AN_AUDIENCE.search(first)


def verify_summary(summary: EventSummary, source_text: str, names: Iterable[str]) -> VerifiedSummary:
    names = tuple(names)
    haystack = normalize(source_text)
    source_numbers = set(DIGITS.findall(haystack))
    flags: list[str] = []

    audiences: list[str] = []
    audience_evidence: list[str] = []
    for item in summary.audiences:
        if item.value is None:
            continue
        if item.evidence and normalize(item.evidence) in haystack:
            if _limits_who_may_come(item.value, item.evidence):
                audience_evidence.append(item.evidence)
                if item.value not in audiences:
                    audiences.append(item.value)
        elif "evidence_mismatch:audiences" not in flags:
            flags.append("evidence_mismatch:audiences")

    if not summary.sentences:
        return VerifiedSummary(None, audiences, audience_evidence, flags)

    reasons: list[str] = []
    for item in summary.sentences:
        if normalize(item.evidence) not in haystack:
            reasons.append("evidence")
        if not set(DIGITS.findall(normalize(item.text))) <= source_numbers:
            reasons.append("number")
        if _style_violation(_mask(item.text, names, " ")):
            reasons.append("style")
    draft = "".join(item.text for item in summary.sentences)
    evidence = " / ".join(item.evidence for item in summary.sentences)
    if reasons:
        flags += [f"summary_rejected:{reason}" for reason in dict.fromkeys(reasons)]
        flags.append("evidence_mismatch:summary")
        return VerifiedSummary(None, audiences, audience_evidence, flags, evidence, draft)
    return VerifiedSummary(draft, audiences, audience_evidence, flags, evidence)


def attach_summary(record: EventRecord, page_text: str, model: SummaryModel | None) -> EventRecord:
    if model is None:
        return record
    facts = {
        "name": record.name,
        "venue_name": record.venue_name,
        "fee_text": record.fee_text,
        "is_free": record.is_free,
    }
    try:
        summary = model.summarize(page_text, record.source_url, facts)
    except Exception as error:
        log.warning("summary failed for %s: %r", record.source_url, error)
        return record.model_copy(update={"flags": [*record.flags, "summary_failed"]})
    result = verify_summary(summary, page_text, (record.name, record.venue_name, record.organizer_name))
    evidence = dict(record.evidence)
    if result.evidence:
        evidence["summary"] = result.evidence
    if result.audiences:
        evidence["audiences"] = " / ".join(result.audience_evidence)
    return record.model_copy(
        update={
            "summary": result.text or result.draft,
            "audiences": result.audiences,
            "evidence": evidence,
            "flags": [*record.flags, *result.flags],
        }
    )


class ClaudeSummaryModel:
    def __init__(self, client, effort: str = "medium", budget: AIBudget | None = None) -> None:
        self.client = client
        self.model = SUMMARY_MODEL
        self.effort = effort
        self.budget = budget

    def summarize(self, page_text: str, page_url: str, facts: dict) -> EventSummary:
        if self.budget is not None:
            self.budget.check_cost()
        facts_json = json.dumps(facts, ensure_ascii=False)
        content = f"ページのURL: {page_url}\n\n<facts>\n{facts_json}\n</facts>\n\n<page>\n{page_text}\n</page>"
        response = self.client.beta.messages.parse(
            model=self.model,
            max_tokens=MAX_OUTPUT_TOKENS,
            system=SYSTEM_PROMPT,
            messages=[{"role": "user", "content": content}],
            output_config={"effort": self.effort},
            output_format=EventSummary,
        )
        if self.budget is not None:
            self.budget.charge(self.model, response.usage)
        if response.stop_reason == "refusal":
            category = response.stop_details.category if response.stop_details else None
            raise RefusedError(f"model declined the page (category={category})")
        if response.stop_reason == "max_tokens" or response.parsed_output is None:
            raise ExtractionFailed(f"no parsed output (stop_reason={response.stop_reason})")
        return response.parsed_output
