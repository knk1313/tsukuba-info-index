from dataclasses import replace
from datetime import date, time, timedelta

import httpx
import pytest

from tsukuba_pipeline.adapters.ai_events import (
    AI_EVENT_ADAPTERS,
    AIEventAdapter,
    PageTooLong,
    rss_links,
    select_links,
)
from tsukuba_pipeline.adapters.base import FetchFailure, PermanentExtractError, SourceSpec
from tsukuba_pipeline.extract_ai import (
    AIBudget,
    AIEventPage,
    AIEventStatus,
    AIOccurrence,
    BudgetExceeded,
    EvidencedBool,
    EvidencedText,
    ExtractionFailed,
    RefusedError,
    page_text,
    verify,
)
from tsukuba_pipeline.http import FetchResult, RobotsDisallowed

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


def on_days(evidence: str, *days: str) -> AIEventPage:
    return event_page(
        occurrences=[
            AIOccurrence(starts_on=day, ends_on=day, start_time=None, end_time=None, evidence=evidence) for day in days
        ]
    )


@pytest.mark.parametrize(
    "written",
    [
        "1月10日（土）・17日（土）・24日（土）",
        "令和9年1月10日、17日、24日",
        "１月１０日(土),１７日(土),２４日(土) 各日10時から",
    ],
)
def test_later_days_written_without_their_month_belong_to_the_month_before_them_so_no_session_is_dropped(written):
    page = on_days(written, "2027-01-10", "2027-01-17", "2027-01-24")
    result = verify(page, f"冬のおはなし会\n{written}", "https://example.com/e1", "ushiku", TODAY)
    assert [o.starts_on.day for o in result.record.occurrences] == [10, 17, 24]
    assert result.mismatches == ["venue_name", "fee_text", "is_free", "organizer_name"]


def test_a_day_without_a_month_takes_the_nearest_month_before_it_and_not_another_one_on_the_page():
    written = "12月20日・27日、1月10日・17日"
    source = f"冬のおはなし会\n{written}"
    right = verify(on_days(written, "2026-12-27", "2027-01-17"), source, "https://example.com/e1", "ushiku", TODAY)
    assert len(right.record.occurrences) == 2
    wrong = verify(on_days(written, "2026-12-17", "2027-01-27"), source, "https://example.com/e1", "ushiku", TODAY)
    assert wrong.record.occurrences == []


@pytest.mark.parametrize(
    "written", ["1月10日から3日間", "1月10日（3日前までに申込）", "1月10日（申込から3日以内）", "1月10日（3日目）"]
)
def test_a_number_of_days_is_not_a_date(written):
    page = on_days(written, "2027-01-03")
    source = f"冬のおはなし会\n{written}"
    assert verify(page, source, "https://example.com/e1", "ushiku", TODAY).record.occurrences == []


def test_a_day_with_no_month_before_it_is_dropped():
    page = on_days("毎月10日", "2027-01-10")
    source = "冬のおはなし会\n毎月10日"
    assert verify(page, source, "https://example.com/e1", "ushiku", TODAY).record.occurrences == []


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


def test_sessions_of_the_same_day_are_all_kept_in_the_order_they_start_and_a_repeated_one_is_kept_once():
    def session(start: str | None, end: str | None) -> AIOccurrence:
        quote = "12月20日（日曜日）"
        return AIOccurrence(
            starts_on="2026-12-20", ends_on="2026-12-20", start_time=start, end_time=end, evidence=quote
        )

    page = event_page(
        occurrences=[session("14:00", "15:00"), session(None, None), session("10:00", "11:00"), session("10:00", None)]
    )
    record = verify(page, PAGE, "https://example.com/e1", "ushiku", TODAY).record
    assert [(o.start_time, o.end_time) for o in record.occurrences] == [
        (time(10), time(11)),
        (time(14), time(15)),
        (None, None),
    ]


def test_an_event_held_in_another_covered_city_belongs_to_that_city_and_not_to_the_site_that_announced_it():
    source = PAGE.replace("牛久市立中央図書館 2階", "会議室（茨城県龍ヶ崎市3710番地）")
    address = EvidencedText(value="茨城県龍ヶ崎市3710番地", evidence="茨城県龍ヶ崎市3710番地")
    page = event_page(venue_name=EvidencedText(value="会議室", evidence="会場 会議室"), address=address)
    assert verify(page, source, "https://example.com/e1", "ushiku", TODAY).record.city_slug == "ryugasaki"


def test_an_address_that_is_not_on_the_page_does_not_move_the_event_to_another_city():
    page = event_page(address=EvidencedText(value="土浦市大和町1-1", evidence="土浦市大和町1-1"))
    record = verify(page, PAGE, "https://example.com/e1", "ushiku", TODAY).record
    assert (record.city_slug, record.address) == ("ushiku", None)


def test_an_event_outside_the_covered_cities_is_flagged_beside_the_facts_that_failed_the_check():
    source = PAGE.replace("牛久市立中央図書館 2階", "水戸市民会館").replace("無料", "500円")
    page = event_page(
        venue_name=EvidencedText(value="水戸市民会館", evidence="会場 水戸市民会館"),
        is_free=EvidencedBool(value=None, evidence=None),
    )
    record = verify(page, source, "https://example.com/e1", "ushiku", TODAY).record
    assert record.city_slug == "ushiku"
    assert record.flags == ["evidence_mismatch:fee_text", "outside_covered_cities:水戸市"]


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


def test_toride_leaves_out_the_consultations_of_the_city_which_fill_half_of_its_calendar_and_keeps_every_other_event():
    consultations = [
        "jinken/202701122",
        "fujishirosodan/20270113",
        "horitsu/202701202",
        "sharoshi/20270116",
        "gyoseishoshi/20270124",
        "shihoshoshi/20270203",
        "godosodan/202701312",
    ]
    events = [
        "art/event/tsa2025m",
        "art/event/tsa2025",
        "art/event/20270123bumon",
        "art/event/20270210_maternity_concert_event",
        "sanshin/event/57donndoevent",
        "sanshin/event/58takoageevent",
        "life-long/event/sodan-concert",
    ]
    site = "https://www.city.toride.ibaraki.jp"
    listed = [f"{site}/shimin-sodan/event/{page}.html" for page in consultations]
    kept = [f"{site}/{page}.html" for page in events]
    toride = next(adapter for adapter in AI_EVENT_ADAPTERS if adapter.spec.slug == "toride-events")
    chosen = select_links(listed + kept, "www.city.toride.ibaraki.jp", toride.include, toride.exclude, toride.max_pages)
    assert chosen == kept


LISTING = "https://a.example/rss.xml"
PAGES = [f"https://a.example/e/{n}.html" for n in range(1, 4)]


class ListingFetcher:
    def __init__(self, errors: dict[str, Exception]) -> None:
        self.errors = errors

    def get(self, url: str) -> FetchResult:
        if url in self.errors:
            raise self.errors[url]
        if url == LISTING:
            items = "".join(f"<item><link>{page}</link></item>" for page in PAGES)
            body = f"<rss><channel>{items}</channel></rss>".encode()
        else:
            body = b"<html><body><main>page</main></body></html>"
        return FetchResult(url=url, status=200, content_type="text/html", body=body)


def listing_adapter() -> AIEventAdapter:
    spec = SourceSpec(
        slug="t-listing",
        name="t-listing",
        url=LISTING,
        fetch_method="rss",
        license="test",
        attribution="test",
        commercial_use="allowed",
        permission_required=False,
        fetch_interval=timedelta(days=1),
        open_data=False,
    )
    return AIEventAdapter(spec=spec, city_slug="ushiku", listing_url=LISTING, listing_kind="rss")


def status_error(status: int) -> httpx.HTTPStatusError:
    request = httpx.Request("GET", PAGES[1])
    return httpx.HTTPStatusError(str(status), request=request, response=httpx.Response(status, request=request))


@pytest.mark.parametrize(
    "error",
    [httpx.ReadTimeout("timed out"), httpx.ConnectError("refused"), status_error(503), status_error(429)],
)
def test_a_page_that_failed_to_load_for_a_passing_reason_is_returned_as_a_failure_beside_the_pages_that_loaded(error):
    documents = listing_adapter().fetch(ListingFetcher({PAGES[1]: error}))
    assert [d.url for d in documents] == [LISTING, PAGES[0], PAGES[2]]
    assert documents.failures == [FetchFailure(url=PAGES[1], message=repr(error))]


@pytest.mark.parametrize("error", [status_error(404), status_error(410), RobotsDisallowed(PAGES[1])])
def test_a_page_that_is_gone_or_refused_by_robots_txt_is_left_out_without_a_failure_so_its_event_can_go_stale(error):
    documents = listing_adapter().fetch(ListingFetcher({PAGES[1]: error}))
    assert [d.url for d in documents] == [LISTING, PAGES[0], PAGES[2]]
    assert documents.failures == []


KNOWN = "https://a.example/e/9.html"


def test_an_event_page_that_dropped_off_the_listing_is_still_read_after_the_listed_ones_and_only_once():
    adapter = listing_adapter().with_known_pages([KNOWN, PAGES[0]])
    assert [d.url for d in adapter.fetch(ListingFetcher({}))] == [LISTING, *PAGES, KNOWN]


def test_known_pages_are_read_even_when_the_listing_alone_reaches_the_page_limit():
    adapter = replace(listing_adapter(), max_pages=1).with_known_pages([KNOWN])
    assert [d.url for d in adapter.fetch(ListingFetcher({}))] == [LISTING, PAGES[0], KNOWN]


def test_a_known_page_on_another_host_is_never_requested():
    adapter = listing_adapter().with_known_pages(["https://b.example/e/9.html"])
    assert [d.url for d in adapter.fetch(ListingFetcher({}))] == [LISTING, *PAGES]


@pytest.mark.parametrize("error", [status_error(404), status_error(503), httpx.ReadTimeout("timed out")])
def test_a_known_page_that_does_not_load_counts_as_missing_and_never_blocks_the_rest_of_its_source(error):
    documents = listing_adapter().with_known_pages([KNOWN]).fetch(ListingFetcher({KNOWN: error}))
    assert [d.url for d in documents] == [LISTING, *PAGES]
    assert documents.failures == []


class RedirectingFetcher(ListingFetcher):
    def __init__(self, targets: dict[str, str]) -> None:
        super().__init__({})
        self.targets = targets

    def get(self, url: str) -> FetchResult:
        return replace(super().get(url), final_url=self.targets.get(url, url))


def test_a_known_page_that_now_leads_to_another_page_is_gone_so_a_moved_event_is_not_kept_twice():
    adapter = listing_adapter().with_known_pages([KNOWN])
    moved = adapter.fetch(RedirectingFetcher({KNOWN: "https://a.example/event/9.html"}))
    assert KNOWN not in [d.url for d in moved]
    same_page = adapter.fetch(RedirectingFetcher({KNOWN: "http://www.a.example/e/9.html?x=1"}))
    assert KNOWN in [d.url for d in same_page]


def test_a_listed_page_is_read_wherever_it_leads_because_the_listing_vouches_for_it():
    documents = listing_adapter().fetch(RedirectingFetcher({PAGES[0]: "https://a.example/event/1.html"}))
    assert PAGES[0] in [d.url for d in documents]


def test_a_listing_that_fails_to_load_still_fails_the_whole_fetch():
    with pytest.raises(httpx.ReadTimeout):
        listing_adapter().fetch(ListingFetcher({LISTING: httpx.ReadTimeout("timed out")}))


@pytest.mark.parametrize("error", [PageTooLong, RefusedError, ExtractionFailed])
def test_failures_that_would_repeat_for_the_same_page_text_are_permanent_so_the_page_is_not_retried(error):
    assert issubclass(error, PermanentExtractError)


def test_running_out_of_ai_budget_is_not_permanent_so_the_page_is_extracted_on_a_later_run():
    assert not issubclass(BudgetExceeded, PermanentExtractError)


def usage(input_tokens: int, output_tokens: int):
    from types import SimpleNamespace

    return SimpleNamespace(input_tokens=input_tokens, output_tokens=output_tokens)


def test_charging_usage_adds_the_haiku_price_to_the_spent_amount():
    budget = AIBudget(limit=10, cost_limit_usd=1.0)
    budget.charge("claude-haiku-5-5", usage(1_000_000, 1_000_000))
    assert budget.spent_usd == pytest.approx(0.60)


def test_an_unknown_model_is_charged_at_the_highest_known_price():
    budget = AIBudget(limit=10, cost_limit_usd=100.0)
    budget.charge("some-future-model", usage(1_000_000, 0))
    assert budget.spent_usd == pytest.approx(2.0)


def test_no_new_document_starts_once_the_spent_amount_reaches_the_cost_limit():
    budget = AIBudget(limit=10, cost_limit_usd=0.01)
    budget.take()
    budget.charge("claude-haiku-5-5", usage(100_000, 0))
    with pytest.raises(BudgetExceeded, match="cost"):
        budget.take()


def test_a_call_that_ends_over_the_cost_limit_is_the_last_one_so_the_overshoot_is_at_most_one_call():
    budget = AIBudget(limit=10, cost_limit_usd=0.001)
    budget.check_cost()
    budget.charge("claude-haiku-5-5", usage(60_000, 16_000))
    with pytest.raises(BudgetExceeded):
        budget.check_cost()


def test_without_a_cost_limit_only_the_document_limit_applies():
    budget = AIBudget(limit=2)
    budget.charge("claude-haiku-5-5", usage(10_000_000, 10_000_000))
    budget.take()
    budget.check_cost()


def claude_client(parsed):
    from types import SimpleNamespace

    seen: dict = {}

    def parse(**kwargs):
        seen.update(kwargs)
        return SimpleNamespace(stop_reason="end_turn", stop_details=None, parsed_output=parsed, usage=usage(1000, 500))

    return SimpleNamespace(beta=SimpleNamespace(messages=SimpleNamespace(parse=parse))), seen


def test_the_extraction_call_has_no_server_side_fallback_and_charges_its_usage_to_the_budget():
    from tsukuba_pipeline.extract_ai import ClaudePageModel

    client, seen = claude_client(event_page())
    budget = AIBudget(limit=5, cost_limit_usd=1.0)
    ClaudePageModel(client, "claude-haiku-5-5", budget=budget).extract(PAGE, "u")
    assert "fallbacks" not in seen and "betas" not in seen
    assert budget.spent_usd == pytest.approx(1000 * 0.10 / 1e6 + 500 * 0.50 / 1e6)


def test_the_extraction_call_is_not_made_when_the_cost_limit_is_already_reached():
    from tsukuba_pipeline.extract_ai import ClaudePageModel

    client, seen = claude_client(event_page())
    budget = AIBudget(limit=5, cost_limit_usd=0.0)
    with pytest.raises(BudgetExceeded):
        ClaudePageModel(client, "claude-haiku-5-5", budget=budget).extract(PAGE, "u")
    assert seen == {}


class FakeLedger:
    def __init__(self, spent_today: float = 0.0):
        self.spent = spent_today
        self.records: list[tuple[str, int, int, float]] = []

    def spent_today(self) -> float:
        return self.spent

    def record(self, model: str, input_tokens: int, output_tokens: int, cost_usd: float) -> None:
        self.records.append((model, input_tokens, output_tokens, cost_usd))
        self.spent += cost_usd


def test_no_call_starts_once_todays_spending_across_all_runs_reaches_the_daily_limit():
    budget = AIBudget(limit=10, cost_limit_usd=0.5, daily_limit_usd=1.7, ledger=FakeLedger(spent_today=1.7))
    with pytest.raises(BudgetExceeded, match="daily"):
        budget.check_cost()
    with pytest.raises(BudgetExceeded, match="daily"):
        budget.take()


def test_a_run_may_call_while_todays_spending_is_below_the_daily_limit():
    budget = AIBudget(limit=10, cost_limit_usd=0.5, daily_limit_usd=1.7, ledger=FakeLedger(spent_today=1.69))
    budget.check_cost()
    budget.take()


def test_every_charge_is_written_to_the_ledger_so_the_next_run_sees_it():
    ledger = FakeLedger()
    budget = AIBudget(limit=10, cost_limit_usd=0.5, daily_limit_usd=1.7, ledger=ledger)
    budget.charge("claude-haiku-5-5", usage(1000, 500))
    assert ledger.records == [("claude-haiku-5-5", 1000, 500, pytest.approx(1000 * 0.10 / 1e6 + 500 * 0.50 / 1e6))]
    later_run = AIBudget(limit=10, cost_limit_usd=0.5, daily_limit_usd=0.0001, ledger=ledger)
    with pytest.raises(BudgetExceeded, match="daily"):
        later_run.check_cost()


def test_the_per_run_limit_still_applies_under_the_daily_limit():
    budget = AIBudget(limit=10, cost_limit_usd=0.001, daily_limit_usd=1.7, ledger=FakeLedger())
    budget.charge("claude-haiku-5-5", usage(100_000, 0))
    with pytest.raises(BudgetExceeded, match="cost limit"):
        budget.check_cost()
