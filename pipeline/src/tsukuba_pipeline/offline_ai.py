import hashlib
import json
from dataclasses import dataclass, field
from importlib.resources import files
from pathlib import Path

from tsukuba_pipeline.extract_ai import PROMPT_VERSION, AIEventPage, AIEventStatus, EvidencedBool, EvidencedText
from tsukuba_pipeline.summarize import SUMMARY_PROMPT_VERSION, SYSTEM_PROMPT, EventSummary


def page_key(url: str) -> str:
    return hashlib.sha256(url.encode("utf-8")).hexdigest()[:16]


def _skip(reason: str) -> AIEventPage:
    nothing = EvidencedText(value=None, evidence=None)
    return AIEventPage(
        is_event=False,
        is_event_reason=reason,
        name=nothing,
        occurrences=[],
        event_status=AIEventStatus(value="unknown", evidence=None),
        venue_name=nothing,
        address=nothing,
        fee_text=nothing,
        is_free=EvidencedBool(value=None, evidence=None),
        organizer_name=nothing,
        application_url=nothing,
    )


@dataclass
class ExportPageModel:
    directory: Path
    city_by_url: dict[str, str] = field(default_factory=dict)
    model: str = "export"
    exported: int = 0

    def extract(self, page_text: str, page_url: str) -> AIEventPage:
        pending = self.directory / "pending"
        pending.mkdir(parents=True, exist_ok=True)
        payload = {"url": page_url, "text": page_text}
        (pending / f"{page_key(page_url)}.json").write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        self.exported += 1
        return _skip("exported for offline extraction")


@dataclass
class ReplayPageModel:
    directory: Path
    model: str
    missing: int = 0

    def extract(self, page_text: str, page_url: str) -> AIEventPage:
        path = self.directory / "responses" / f"{page_key(page_url)}.json"
        if not path.exists():
            self.missing += 1
            return _skip("no offline response")
        return AIEventPage.model_validate_json(path.read_text(encoding="utf-8"))


@dataclass
class ExportSummaryModel:
    directory: Path
    model: str = "export"
    exported: int = 0

    def summarize(self, page_text: str, page_url: str, facts: dict) -> EventSummary:
        pending = self.directory / "pending-summary"
        pending.mkdir(parents=True, exist_ok=True)
        payload = {"url": page_url, "text": page_text, "facts": facts}
        (pending / f"{page_key(page_url)}.json").write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        self.exported += 1
        return EventSummary(sentences=[], audiences=[])


@dataclass
class ReplaySummaryModel:
    directory: Path
    model: str = "replay"
    missing: int = 0

    def summarize(self, page_text: str, page_url: str, facts: dict) -> EventSummary:
        path = self.directory / "responses-summary" / f"{page_key(page_url)}.json"
        if not path.exists():
            self.missing += 1
            return EventSummary(sentences=[], audiences=[])
        return EventSummary.model_validate_json(path.read_text(encoding="utf-8"))


def prepare_offline_directory(directory: Path) -> None:
    for name in ("pending", "responses", "pending-summary", "responses-summary"):
        (directory / name).mkdir(parents=True, exist_ok=True)
    (directory / "summary-schema.json").write_text(
        json.dumps(EventSummary.model_json_schema(), ensure_ascii=False, indent=1), encoding="utf-8"
    )
    summary_guide = files("tsukuba_pipeline") / "prompts" / f"{SUMMARY_PROMPT_VERSION}-offline.md"
    (directory / "summary-instructions.md").write_text(
        summary_guide.read_text(encoding="utf-8") + "\n" + SYSTEM_PROMPT, encoding="utf-8"
    )
    (directory / "schema.json").write_text(
        json.dumps(AIEventPage.model_json_schema(), ensure_ascii=False, indent=1), encoding="utf-8"
    )
    guide = files("tsukuba_pipeline") / "prompts" / f"{PROMPT_VERSION}-offline.md"
    (directory / "instructions.md").write_text(guide.read_text(encoding="utf-8"), encoding="utf-8")
