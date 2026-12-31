from collections.abc import Sequence
from dataclasses import replace
from datetime import date

import httpx
import pytest

from tsukuba_pipeline.adapters.ai_events import AI_EVENT_ADAPTERS
from tsukuba_pipeline.adapters.base import FetchedDocuments, FetchFailure
from tsukuba_pipeline.http import FetchResult

ADAPTERS = {adapter.spec.slug: adapter for adapter in AI_EVENT_ADAPTERS}
TORIDE = ADAPTERS["toride-events"]
RYUGASAKI = ADAPTERS["ryugasaki-events"]

TORIDE_SITE = "https://www.city.toride.ibaraki.jp"
TORIDE_CALENDAR = f"{TORIDE_SITE}/cgi-bin/event_cal_multi/calendar.cgi?type=2"
JANUARY = f"{TORIDE_CALENDAR}&year=2027&month=1"
FEBRUARY = f"{TORIDE_CALENDAR}&year=2027&month=2"
RYUGASAKI_CALENDAR = "https://www.city.ryugasaki.ibaraki.jp/event/calendar/list_calendar"


def page(name: str) -> str:
    return f"{TORIDE_SITE}/art/event/{name}.html"


class Site:
    def __init__(self, listings: dict[str, Sequence[str]], errors: dict[str, Exception] | None = None) -> None:
        self.listings = listings
        self.errors = errors or {}
        self.requested: list[str] = []

    def get(self, url: str) -> FetchResult:
        self.requested.append(url)
        if url in self.errors:
            raise self.errors[url]
        links = "".join(f'<a href="{link}">x</a>' for link in self.listings.get(url, ()))
        body = f"<html><body><main>{links}</main></body></html>".encode()
        return FetchResult(url=url, status=200, content_type="text/html", body=body)


def read(site: Site, today: date = date(2026, 12, 31), adapter=TORIDE, **changes) -> FetchedDocuments:
    return replace(adapter, today=lambda: today, **changes).fetch(site)


def gone(url: str) -> httpx.HTTPStatusError:
    request = httpx.Request("GET", url)
    return httpx.HTTPStatusError("404", request=request, response=httpx.Response(404, request=request))


def test_a_calendar_that_shows_one_month_is_read_two_months_ahead_so_an_event_is_on_the_site_before_its_month_begins():
    site = Site({TORIDE_CALENDAR: [page("dec")], JANUARY: [page("jan")], FEBRUARY: [page("feb")]})
    assert [d.url for d in read(site)] == [TORIDE_CALENDAR, page("dec"), page("jan"), page("feb")]


@pytest.mark.parametrize(
    ("adapter", "today", "months"),
    [
        (TORIDE, date(2026, 11, 30), [f"{TORIDE_CALENDAR}&year=2026&month=12", JANUARY]),
        (TORIDE, date(2026, 12, 1), [JANUARY, FEBRUARY]),
        (RYUGASAKI, date(2026, 12, 31), [f"{RYUGASAKI_CALENDAR}202701.html", f"{RYUGASAKI_CALENDAR}202702.html"]),
        (RYUGASAKI, date(2027, 1, 31), [f"{RYUGASAKI_CALENDAR}202702.html", f"{RYUGASAKI_CALENDAR}202703.html"]),
    ],
)
def test_the_months_ahead_follow_the_calendar_across_the_year_end_and_from_the_last_day_of_a_long_month(
    adapter, today, months
):
    site = Site({})
    read(site, today, adapter)
    assert site.requested == [adapter.listing_url, *months]


def test_only_the_calendars_that_show_one_month_ask_for_more_and_a_feed_is_read_once():
    assert {slug for slug, adapter in ADAPTERS.items() if adapter.month_url} == {"toride-events", "ryugasaki-events"}
    feed = ADAPTERS["ushiku-events"]
    assert feed.month_listing_urls() == []


def test_a_page_listed_in_two_months_is_read_once():
    both = page("exhibition")
    site = Site({JANUARY: [both], FEBRUARY: [both]})
    assert [d.url for d in read(site)] == [TORIDE_CALENDAR, both]


def test_the_page_limit_counts_each_month_apart_so_a_full_month_never_pushes_out_the_next_one():
    site = Site({TORIDE_CALENDAR: [page("dec1"), page("dec2")], JANUARY: [page("jan")], FEBRUARY: [page("feb")]})
    assert [d.url for d in read(site, max_pages=1)] == [TORIDE_CALENDAR, page("dec1"), page("jan"), page("feb")]


def test_a_later_month_that_fails_for_a_passing_reason_is_a_failure_and_the_other_months_are_still_read():
    error = httpx.ReadTimeout("timed out")
    documents = read(Site({TORIDE_CALENDAR: [page("dec")], FEBRUARY: [page("feb")]}, {JANUARY: error}))
    assert [d.url for d in documents] == [TORIDE_CALENDAR, page("dec"), page("feb")]
    assert documents.failures == [FetchFailure(url=JANUARY, message=repr(error))]


def test_a_later_month_the_city_has_not_made_yet_is_left_out_without_a_failure():
    documents = read(Site({TORIDE_CALENDAR: [page("dec")]}, {FEBRUARY: gone(FEBRUARY)}))
    assert [d.url for d in documents] == [TORIDE_CALENDAR, page("dec")]
    assert documents.failures == []


def test_a_later_month_that_leads_to_another_page_is_not_taken_for_a_calendar_so_the_links_of_a_top_page_stay_out():
    class MovedSite(Site):
        def get(self, url: str) -> FetchResult:
            moved = f"{TORIDE_SITE}/index.html" if url == FEBRUARY else url
            return replace(super().get(url), final_url=moved)

    documents = read(MovedSite({JANUARY: [page("jan")], FEBRUARY: [page("news")]}))
    assert [d.url for d in documents] == [TORIDE_CALENDAR, page("jan")]
    assert documents.failures == []


def test_the_current_month_that_fails_still_fails_the_whole_fetch():
    with pytest.raises(httpx.ReadTimeout):
        read(Site({JANUARY: [page("jan")]}, {TORIDE_CALENDAR: httpx.ReadTimeout("timed out")}))


def test_the_calendar_of_a_later_month_is_never_handed_to_the_ai_as_an_event_page():
    calendars = [f"{RYUGASAKI_CALENDAR}202701.html", f"{RYUGASAKI_CALENDAR}202702.html"]
    event = "https://www.city.ryugasaki.ibaraki.jp/kurashi/kankyo/pet/dogcat-jyoutokai.html"
    site = Site({url: [*calendars, event] for url in (RYUGASAKI.listing_url, *calendars)})
    assert [d.url for d in read(site, adapter=RYUGASAKI)] == [RYUGASAKI.listing_url, event]
