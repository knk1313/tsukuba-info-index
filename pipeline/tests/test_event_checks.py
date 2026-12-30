import json
from dataclasses import replace
from datetime import UTC, date, datetime, timedelta

import pytest

from tsukuba_pipeline.adapters.ai_events import AI_EVENT_ADAPTERS
from tsukuba_pipeline.adapters.base import ExtractContext
from tsukuba_pipeline.adapters.event_checks import event_checks, parse_event_checks, with_check
from tsukuba_pipeline.extract_ai import (
    AIBudget,
    AIEventPage,
    AIEventStatus,
    AIOccurrence,
    EvidencedBool,
    EvidencedText,
    page_text,
)
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.storage import content_hash
from tsukuba_pipeline.summarize import MAX_SENTENCE_CHARS, EventSummary, SummarySentence, verify_summary

CONTEXT = ExtractContext(today=date(2026, 12, 30))
URL = "https://www.town.ami.lg.jp/0000015699.html"
PAGE = "集団健診 2月14日 さわやかセンター 事前の申込は不要 料金1,300円 基本の健診は無料"
AMI = next(adapter for adapter in AI_EVENT_ADAPTERS if adapter.spec.slug == "ami-news")


def entry(**overrides) -> dict:
    data = {
        "url": URL,
        "checked_at": "2026-12-30T12:00:00+09:00",
        "fee_text": {"value": "74歳までは1,300円。75歳からは無料", "words": ["料金1,300円", "基本の健診は無料"]},
        "is_free": {"value": False, "words": ["料金1,300円"]},
        "summary": {"value": "予約の要らない健診です。", "words": ["事前の申込は不要"]},
    }
    return {name: value for name, value in {**data, **overrides}.items() if value is not None}


def checks(*entries: dict):
    return parse_event_checks(json.dumps(list(entries), ensure_ascii=False).encode())


class Model:
    model = "fake"

    def extract(self, text: str, url: str) -> AIEventPage:
        nothing = EvidencedText(value=None, evidence=None)
        return AIEventPage(
            is_event=True,
            is_event_reason="",
            name=EvidencedText(value="集団健診", evidence="集団健診"),
            occurrences=[
                AIOccurrence(
                    starts_on="2027-02-14", ends_on="2027-02-14", start_time=None, end_time=None, evidence="2月14日"
                )
            ],
            event_status=AIEventStatus(value="scheduled", evidence="2月14日"),
            venue_name=EvidencedText(value="さわやかセンター", evidence="さわやかセンター"),
            address=nothing,
            fee_text=EvidencedText(value="1,300円", evidence="料金1,300円"),
            is_free=EvidencedBool(value=False, evidence="料金1,300円"),
            organizer_name=nothing,
            application_url=nothing,
        )


class Summary:
    model = "fake"

    def __init__(self, text: str = "健診です。") -> None:
        self.text = text

    def summarize(self, text: str, url: str, facts: dict) -> EventSummary:
        return EventSummary(sentences=[SummarySentence(text=self.text, evidence="集団健診")], audiences=[])


class Fetcher:
    def get(self, url: str) -> FetchResult:
        listing = f"<rss><item><link>{URL}</link></item><item><link>{URL}?x</link></item></rss>"
        other = "<rss><item><link>https://www.town.ami.lg.jp/1.html</link></item></rss>"
        body = listing.replace("</rss>", other.removeprefix("<rss>")) if url == AMI.listing_url else page()
        return FetchResult(url=url, status=200, content_type="text/html", body=body.encode())


def page(text: str = PAGE) -> str:
    return f"<html><body><main><p>{text}</p></main></body></html>"


def read(entries: list[dict], text: str = PAGE, summary: str = "健診です。"):
    adapter = replace(AMI, checks=checks(*entries)).bind(Model(), AIBudget(limit=5), Summary(summary))
    document = FetchResult(url=URL, status=200, content_type="text/html", body=page(text).encode())
    [record] = adapter.extract(document, CONTEXT)
    return record


def fetched(entries: list[dict]) -> dict[str, bytes]:
    documents = replace(AMI, checks=checks(*entries)).fetch(Fetcher())
    return {document.url: document.body for document in documents}


def test_a_value_checked_by_hand_replaces_what_the_ai_wrote_each_time_the_page_is_read():
    for ai_text in ("健診です。", "別の文です。"):
        record = read([entry()], summary=ai_text)
        assert record.summary == "予約の要らない健診です。"
        assert record.fee_text == "74歳までは1,300円。75歳からは無料"
        assert record.evidence["fee_text"] == "料金1,300円 / 基本の健診は無料"


def test_what_was_not_checked_by_hand_stays_as_the_ai_read_it():
    record = read([entry(summary=None)])
    assert (record.name, record.venue_name, record.summary) == ("集団健診", "さわやかセンター", "健診です。")
    assert record.occurrences[0].starts_on == date(2027, 2, 14)
    assert read([]).fee_text == "1,300円"


def test_a_checked_value_gives_way_to_the_new_reading_once_its_words_are_gone_from_the_page_and_the_others_stay():
    record = read([entry()], text=PAGE.replace("基本の健診は無料", ""))
    assert record.fee_text == "1,300円"
    assert record.summary == "予約の要らない健診です。"


def test_a_summary_checked_by_hand_is_not_held_back_by_the_faults_of_the_one_it_replaces():
    rejected = "ぜひ来てください。"
    assert "summary_rejected:style" in read([], summary=rejected).flags
    assert read([entry()], summary=rejected).flags == []


def test_the_page_is_read_again_without_forcing_the_source_only_when_its_entry_is_added_changed_or_removed():
    before, added = fetched([]), fetched([entry()])
    changed = fetched([entry(summary=None)])
    assert len({content_hash(documents[URL]) for documents in (before, added, changed)}) == 3
    assert fetched([entry()]) == added
    other = "https://www.town.ami.lg.jp/1.html"
    assert before[other] == added[other] == changed[other]


def test_the_mark_that_makes_the_page_be_read_again_is_not_part_of_the_text_the_ai_reads():
    assert page_text(fetched([entry()])[URL]) == page_text(fetched([])[URL])


@pytest.mark.parametrize(
    "wrong",
    [
        {"summary": None, "fee_text": None, "is_free": None},
        {"is_free": None},
        {"is_free": {"value": "false", "words": ["料金1,300円"]}},
        {"fee_text": {"value": False, "words": ["料金1,300円"]}},
        {"audiences": {"value": "町民", "words": ["集団健診"]}},
        {"summary": {"value": "", "words": ["集団健診"]}},
        {"summary": {"value": "文", "words": [""]}},
        {"summary": {"value": "文", "words": []}},
        {"name": {"value": "健診", "words": ["集団健診"]}},
        {"occurrences": {"value": "2027-02-14", "words": ["2月14日"]}},
        {"checked_at": (datetime.now(UTC) + timedelta(days=1)).isoformat()},
        {"url": "http://www.town.ami.lg.jp/1.html"},
    ],
)
def test_refuses_an_entry_of_the_wrong_kind_or_without_words_or_that_would_change_the_name_or_the_dates(wrong):
    with pytest.raises(ValueError):
        checks(entry(**wrong))


def test_refuses_two_entries_for_one_page():
    with pytest.raises(ValueError, match="同じurl"):
        checks(entry(), entry())


def test_every_ai_source_uses_the_same_file():
    assert event_checks()
    assert all(adapter.corrections == event_checks() for adapter in AI_EVENT_ADAPTERS)


def test_the_texts_written_by_hand_keep_the_style_asked_of_the_ai():
    for check in event_checks().values():
        assert check.summary is not None
        sentences = [f"{text}。" for text in str(check.summary.value).split("。") if text]
        assert max(map(len, sentences)) <= MAX_SENTENCE_CHARS
        written = EventSummary(
            sentences=[SummarySentence(text=text, evidence="根拠") for text in sentences], audiences=[]
        )
        flags = verify_summary(written, "根拠", ("二所ノ関部屋",)).flags
        assert "summary_rejected:style" not in flags, check.url


def test_the_fee_of_the_health_check_tells_the_free_basic_check_of_the_older_group_from_the_paid_one():
    fee = event_checks()["https://www.town.ami.lg.jp/0000015699.html"].fee_text
    assert "1,300円" in fee.value and "無料" in fee.value


def test_a_fee_the_ai_could_not_ground_is_filled_in_and_no_longer_flagged():
    unread = read([]).model_copy(update={"fee_text": None, "is_free": None, "flags": ["evidence_mismatch:fee_text"]})
    record = with_check(unread, PAGE, checks(entry())[URL])
    assert (record.fee_text, record.is_free, record.flags) == ("74歳までは1,300円。75歳からは無料", False, [])


def test_a_missing_check_leaves_the_record_as_it_is():
    record = read([])
    assert with_check(record, PAGE, None) is record
