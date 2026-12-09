from datetime import date, time

import pytest

from tsukuba_pipeline.adapters.ai_events import rss_links, select_links
from tsukuba_pipeline.extract_ai import (
    AIBudget,
    AIEventPage,
    AIEventStatus,
    AIOccurrence,
    BudgetExceeded,
    EvidencedBool,
    EvidencedText,
    page_text,
    verify,
)

TODAY = date(2026, 12, 9)
PAGE = """冬のおはなし会
日時 令和8年12月20日（日曜日）午前10時から11時
会場 牛久市立中央図書館 2階
参加費 無料
主催 牛久市教育委員会"""


def nothing() -> EvidencedText:
    return EvidencedText(value=None, evidence=None)


def event_page(**overrides) -> AIEventPage:
    data = dict(
        is_event=True,
        is_event_reason="特定の日のおはなし会の案内",
        name=EvidencedText(value="冬のおはなし会", evidence="冬のおはなし会"),
        occurrences=[
            AIOccurrence(
                starts_on="2026-12-20",
                ends_on="2026-12-20",
                start_time="10:00",
                end_time="11:00",
                evidence="令和8年12月20日（日曜日）午前10時から11時",
            )
        ],
        event_status=AIEventStatus(value="scheduled", evidence=None),
        venue_name=EvidencedText(value="牛久市立中央図書館", evidence="会場 牛久市立中央図書館"),
        address=nothing(),
        fee_text=EvidencedText(value="無料", evidence="参加費 無料"),
        is_free=EvidencedBool(value=True, evidence="参加費 無料"),
        organizer_name=EvidencedText(value="牛久市教育委員会", evidence="主催 牛久市教育委員会"),
        application_url=nothing(),
    )
    data.update(overrides)
    return AIEventPage(**data)


def test_grounded_values_become_a_record_with_their_evidence():
    result = verify(event_page(), PAGE, "https://example.com/e1", "ushiku", TODAY)
    record = result.record
    assert result.mismatches == []
    assert record.name == "冬のおはなし会"
    assert [(o.starts_on, o.start_time, o.end_time) for o in record.occurrences] == [
        (date(2026, 12, 20), time(10, 0), time(11, 0))
    ]
    assert record.is_free is True
    assert record.evidence["fee_text"] == "参加費 無料"
    assert record.flags == []


def test_a_value_whose_evidence_is_not_on_the_page_is_dropped_and_flagged():
    page = event_page(fee_text=EvidencedText(value="500円", evidence="参加費 500円"))
    result = verify(page, PAGE, "https://example.com/e1", "ushiku", TODAY)
    assert result.record.fee_text is None
    assert result.record.flags == ["evidence_mismatch:fee_text"]


def test_a_value_without_evidence_is_dropped():
    page = event_page(venue_name=EvidencedText(value="中央公民館", evidence=None))
    assert verify(page, PAGE, "https://example.com/e1", "ushiku", TODAY).record.venue_name is None


def test_a_date_whose_evidence_does_not_show_that_month_and_day_is_dropped():
    wrong_day = AIOccurrence(
        starts_on="2026-12-21",
        ends_on="2026-12-21",
        start_time=None,
        end_time=None,
        evidence="令和8年12月20日（日曜日）午前10時から11時",
    )
    result = verify(event_page(occurrences=[wrong_day]), PAGE, "https://example.com/e1", "ushiku", TODAY)
    assert result.record.occurrences == []
    assert "occurrences[0]" in result.mismatches
    assert result.record.missing_required() == ["occurrences"]


def test_evidence_matches_across_full_width_and_whitespace_differences():
    page = event_page(fee_text=EvidencedText(value="無料", evidence="参加費　無料"))
    assert verify(page, PAGE, "https://example.com/e1", "ushiku", TODAY).record.fee_text == "無料"


def test_pages_that_are_not_events_produce_no_record():
    result = verify(event_page(is_event=False, is_event_reason="制度の説明"), PAGE, "u", "ushiku", TODAY)
    assert result.record is None
    assert "制度の説明" in result.skipped_reason


def test_events_that_are_entirely_past_produce_no_record():
    past = AIOccurrence(
        starts_on="2026-12-20",
        ends_on="2026-12-20",
        start_time=None,
        end_time=None,
        evidence="令和8年12月20日（日曜日）午前10時から11時",
    )
    result = verify(event_page(occurrences=[past]), PAGE, "u", "ushiku", date(2027, 1, 1))
    assert result.record is None


def test_a_name_that_is_not_on_the_page_rejects_the_whole_page():
    page = event_page(name=EvidencedText(value="クリスマス会", evidence="クリスマス会"))
    assert verify(page, PAGE, "u", "ushiku", TODAY).record is None


def test_cancellation_is_kept_only_when_written_on_the_page():
    unsupported = event_page(event_status=AIEventStatus(value="cancelled", evidence="中止します"))
    assert verify(unsupported, PAGE, "u", "ushiku", TODAY).record.event_status == "unknown"
    supported = event_page(event_status=AIEventStatus(value="cancelled", evidence="冬のおはなし会"))
    assert verify(supported, PAGE, "u", "ushiku", TODAY).record.event_status == "cancelled"


def test_page_text_drops_navigation_and_scripts():
    html = b"""<html><body><header>site menu</header><nav>links</nav>
    <main><h1>Title</h1><script>var x</script><p>Body text</p></main><footer>copyright</footer></body></html>"""
    assert page_text(html) == "Title\nBody text"


def test_budget_refuses_documents_beyond_its_limit():
    budget = AIBudget(limit=1)
    budget.take()
    with pytest.raises(BudgetExceeded):
        budget.take()


def test_rss_links_reads_rss_items():
    body = b"""<?xml version="1.0"?><rss><channel><link>https://a.example/</link>
    <item><link>https://a.example/1.html</link></item><item><link> https://a.example/2.html </link></item>
    </channel></rss>"""
    assert rss_links(body) == ["https://a.example/1.html", "https://a.example/2.html"]


def test_select_links_keeps_same_host_html_pages_once_and_applies_filters():
    links = [
        "https://a.example/event/1.html",
        "https://a.example/event/1.html#top",
        "https://b.example/event/2.html",
        "https://a.example/event/calendar.cgi?type=2",
        "https://a.example/event/list_calendar.html",
        "https://a.example/news/3.html",
    ]
    assert select_links(links, "a.example", r"/event/", r"list_calendar", 10) == ["https://a.example/event/1.html"]
