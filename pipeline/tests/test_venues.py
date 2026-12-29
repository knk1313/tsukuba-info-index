import json
from datetime import UTC, date, datetime
from urllib.parse import urlsplit

import pytest

from tsukuba_pipeline.adapters.base import ExtractContext
from tsukuba_pipeline.adapters.venues import VENUES, parse_venues
from tsukuba_pipeline.dedupe import match_venue
from tsukuba_pipeline.registry import RULE_ADAPTERS

CONTEXT = ExtractContext(today=date(2026, 12, 27))
OFFICIAL_HOSTS = {"www.city.tsukuba.lg.jp", "www.city.moriya.ibaraki.jp", "www.town.ami.lg.jp"}


def published():
    [document] = VENUES.fetch(None)
    return VENUES.extract(document, CONTEXT)


def venues_in(city_slug: str) -> list[tuple[str, str]]:
    return [(record.external_key, record.name) for record in published() if record.city_slug == city_slug]


def test_is_registered_as_a_hand_checked_source_that_needs_no_ai():
    assert RULE_ADAPTERS["venues"] is VENUES
    spec = VENUES.spec
    assert (spec.fetch_method, spec.open_data, spec.commercial_use) == ("manual", False, "allowed")


def test_every_venue_is_a_facility_that_can_be_published_and_is_backed_by_the_page_of_its_municipality():
    for record in published():
        assert record.kind == "facility"
        assert record.missing_required() == []
        assert urlsplit(record.official_url).hostname in OFFICIAL_HOSTS, record.name
        assert record.verified_at <= datetime.now(UTC)


def test_follows_the_same_rules_as_the_workspaces_for_entries_that_cannot_be_traced():
    entry = json.loads(VENUES.fetch(None)[0].body)[0]
    del entry["evidence"]
    with pytest.raises(ValueError):
        parse_venues(json.dumps([entry]).encode())


@pytest.mark.parametrize(
    ("city", "venue", "key"),
    [
        ("tsukuba", "つくば市立中央図書館", "tsukuba-central-library"),
        ("tsukuba", "つくばカピオホール", "tsukuba-capio"),
        ("tsukuba", "ノバホール", "nova-hall"),
        ("tsukuba", "つくば美術館2階アルスホール", "ars-hall"),
        ("tsukuba", "つくば市役所コミュニティ棟1階会議室1・2", "tsukuba-city-hall-community"),
        ("tsukuba", "大穂保健センター", "oho-health-center"),
        ("tsukuba", "大穂交流センター", "oho-exchange-center"),
        ("moriya", "保健センター（守谷市本町631番地の1）", "moriya-health-center"),
        ("moriya", "市民ギャラリー[守谷市市民交流プラザ]", "moriya-citizens-plaza"),
        ("moriya", "国際交流研修センター（ログハウス） 大ホール", "moriya-log-house"),
        ("moriya", "モリヤガーレ 多目的ホール", "moriya-garre"),
        ("ami", "総合保健福祉会館「さわやかセンター」", "ami-health-welfare-center"),
    ],
)
def test_the_way_events_write_a_venue_leads_to_the_registered_facility(city, venue, key):
    assert match_venue(venue, venues_in(city)) == key


def test_covers_all_sixteen_community_centers_of_tsukuba():
    names = [name for _, name in venues_in("tsukuba") if name.endswith("交流センター")]
    assert len(names) == len(set(names)) == 16


def test_hours_written_with_an_obvious_slip_on_the_official_page_say_what_was_read_in_the_evidence():
    by_key = {record.external_key: record for record in published()}
    assert "午前9時分から午後4時" in by_key["moriya-health-center"].evidence["hours_text"]


def test_takes_the_closed_days_the_page_of_the_city_leaves_blank_from_the_site_of_the_foundation_that_runs_the_hall():
    capio = {record.external_key: record for record in published()}["tsukuba-capio"]
    assert capio.closed_days_text == "年末年始（12月29日〜1月3日）、臨時休館日"
    assert "https://www.tcf.or.jp/" in capio.evidence["closed_days_text"]


def test_dates_the_new_year_closing_of_the_health_center_and_says_in_the_hours_that_its_rooms_are_let_on_weekends():
    center = {record.external_key: record for record in published()}["moriya-health-center"]
    assert center.closed_days_text == "土曜日、日曜日、祝日、年末年始（12月29日〜1月3日）"
    assert center.hours_text == "9:00〜16:00（貸館は土・日曜日も含めて9:00〜21:00）"
