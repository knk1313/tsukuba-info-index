from collections.abc import Sequence
from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta

import pytest
from psycopg.types.json import Jsonb

from tests.local_db import connect_or_skip
from tests.test_runner_db import (
    FROM_A_LIST,
    HALLS,
    HERE,
    POINTS,
    SHOW,
    SHOW_IN_THE_LIST,
    STATUS,
    FakeAdapter,
    KnownPagesAdapter,
    NextDayClock,
    RolledBackRepository,
    day,
    entity,
    library,
    mark_human,
    parade,
    row,
    runner,
    set_aside_events_already_in_the_database,
    spec,
    unlocated,
    upcoming_event,
)
from tsukuba_pipeline.adapters.base import ExtractContext, PermanentExtractError
from tsukuba_pipeline.db import Repository
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.records import Record
from tsukuba_pipeline.runner import Runner, classify_events, locate_places

pytestmark = pytest.mark.db


class Days:
    def __init__(self, repo: Repository) -> None:
        self.repo = repo
        self.clock = NextDayClock()
        self.runner: Runner = replace(runner(repo), now=self.clock)

    def pass_one(self) -> datetime:
        self.clock.next_day()
        return self.clock.value

    def run(self, *args, **kwargs):
        return self.runner.run(FakeAdapter(*args, **kwargs))


@pytest.fixture
def days():
    conn = connect_or_skip()
    try:
        set_aside_events_already_in_the_database(conn)
        yield Days(RolledBackRepository(conn))
    finally:
        conn.rollback()
        conn.close()


def dates(repo: Repository, source: str, key: str = "lib-1") -> tuple[datetime, datetime]:
    e = entity(repo, source, key)
    return e["last_fetched_at"], e["last_verified_at"]


def set_hours(repo: Repository, entity_id, hours: str) -> None:
    repo.conn.execute("update public.places set hours_text = %s where entity_id = %s", (hours, entity_id))


def test_a_place_whose_source_reads_the_same_as_yesterday_was_checked_today_without_being_extracted_again(days):
    adapter = FakeAdapter(spec("t-same", True), [library()])
    days.runner.run(adapter)
    morning = days.pass_one()
    summary = days.runner.run(adapter)
    fetched, verified = dates(days.repo, "t-same")
    assert min(fetched, verified) > morning
    assert (adapter.calls, summary.changed, summary.errors) == (["v1"], 0, 0)
    saved = row(days.repo, "select count(*) as n from public.extractions where external_key = 'lib-1'")
    assert saved["n"] == 1


def test_it_goes_on_day_after_day_so_a_place_checked_every_morning_never_looks_90_days_old(days):
    source = spec("t-every-day", True)
    days.run(source, [library()])
    for _ in range(3):
        morning = days.pass_one()
        days.run(source, [library()])
        assert dates(days.repo, "t-every-day")[1] > morning


def test_a_value_taken_over_from_its_source_today_was_checked_today(days):
    source = spec("t-new-value", True)
    days.run(source, [library()])
    morning = days.pass_one()
    days.run(source, [library(hours_text="9:00〜18:00")], body=b"v2")
    assert dates(days.repo, "t-new-value")[1] > morning


def test_a_skipped_page_is_compared_by_what_its_latest_read_said_and_not_by_an_older_one(days):
    source = spec("t-latest", True)
    days.run(source, [library()])
    days.pass_one()
    days.run(source, [library(hours_text="9:00〜18:00")], body=b"v2")
    morning = days.pass_one()
    days.run(source, [library()], body=b"v2")
    assert dates(days.repo, "t-latest")[1] > morning
    set_hours(days.repo, entity(days.repo, "t-latest", "lib-1")["id"], "9:00〜17:00")
    before = dates(days.repo, "t-latest")[1]
    days.pass_one()
    days.run(source, [library()], body=b"v2")
    assert dates(days.repo, "t-latest")[1] == before


def test_a_value_a_human_corrected_away_from_the_source_is_fetched_but_not_checked_until_the_source_agrees(days):
    source = spec("t-corrected", True)
    days.run(source, [library()])
    entity_id = entity(days.repo, "t-corrected", "lib-1")["id"]
    first = dates(days.repo, "t-corrected")[1]
    set_hours(days.repo, entity_id, "9:00〜19:00")
    mark_human(days.repo, entity_id, "hours_text")
    morning = days.pass_one()
    days.run(source, [library()])
    fetched, verified = dates(days.repo, "t-corrected")
    assert (fetched > morning, verified) == (True, first)

    days.pass_one()
    days.run(source, [library(fee_text="無料")], body=b"v2")
    assert dates(days.repo, "t-corrected")[1] == first

    morning = days.pass_one()
    days.run(source, [library(fee_text="無料", hours_text="9:00〜19:00")], body=b"v3")
    assert dates(days.repo, "t-corrected")[1] > morning
    morning = days.pass_one()
    days.run(source, [], body=b"v3")
    assert dates(days.repo, "t-corrected")[1] > morning


def test_a_value_changed_in_the_database_by_anything_else_is_not_shown_as_checked_against_the_source(days):
    source = spec("t-drifted", True)
    days.run(source, [library()])
    first = dates(days.repo, "t-drifted")[1]
    set_hours(days.repo, entity(days.repo, "t-drifted", "lib-1")["id"], "24時間")
    days.pass_one()
    days.run(source, [library()])
    assert dates(days.repo, "t-drifted")[1] == first


def test_a_hand_checked_place_keeps_the_day_a_human_looked_though_its_list_is_loaded_every_morning(days):
    source = spec("t-by-hand", False)
    looked_at = datetime(2026, 12, 1, 3, 0, tzinfo=UTC)
    days.run(source, [library(verified_at=looked_at)])
    morning = days.pass_one()
    days.run(source, [library(verified_at=looked_at)])
    fetched, verified = dates(days.repo, "t-by-hand")
    assert (fetched > morning, verified) == (True, looked_at)


def test_a_later_check_by_an_admin_is_never_moved_back(days):
    source = spec("t-admin-later", True)
    days.run(source, [library()])
    by_admin = days.clock.value + timedelta(days=30)
    entity_id = entity(days.repo, "t-admin-later", "lib-1")["id"]
    days.repo.conn.execute("update public.entities set last_verified_at = %s where id = %s", (by_admin, entity_id))
    days.pass_one()
    days.run(source, [library()])
    assert dates(days.repo, "t-admin-later")[1] == by_admin


@pytest.mark.parametrize("flag", ["page_unread", "summary_rejected:style", "evidence_mismatch:fee_text"])
def test_a_read_that_could_not_check_everything_shown_does_not_count_today_or_on_the_days_it_is_skipped(days, flag):
    source, key = spec("t-in-part", False), "https://example.com/e/1.html"
    shown = {"fee_text": "500円", "is_free": False, "summary": "公開中の概要"}
    days.run(source, [upcoming_event(**shown)])
    first = dates(days.repo, "t-in-part", key)[1]
    in_part = upcoming_event(flags=[flag], venue_name="公民館", summary="別の概要" if "summary" in flag else None)
    if flag.startswith("summary"):
        in_part = in_part.model_copy(update={"fee_text": "500円", "is_free": False})
    for body in (b"v2", b"v2"):
        morning = days.pass_one()
        assert days.run(source, [in_part], body=body).errors == 0
        fetched, verified = dates(days.repo, "t-in-part", key)
        assert (fetched > morning, verified) == (True, first)
    kept = days.repo.load_snapshot(str(entity(days.repo, "t-in-part", key)["id"]), "event")
    assert (kept["fee_text"], kept["summary"], kept["venue_name"]) == ("500円", "公開中の概要", "公民館")


@pytest.mark.parametrize("status", ["archived", "pending_review"])
def test_what_is_not_on_the_site_is_not_checked(days, status):
    source = spec("t-off-site", True)
    days.run(source, [library()])
    entity_id = entity(days.repo, "t-off-site", "lib-1")["id"]
    first = dates(days.repo, "t-off-site")[1]
    days.repo.conn.execute("update public.entities set status = %s where id = %s", (status, entity_id))
    days.pass_one()
    days.run(source, [library()])
    assert dates(days.repo, "t-off-site")[1] == first


def test_a_place_its_page_dropped_is_not_checked_by_that_page_while_the_ones_still_on_it_are(days):
    source = spec("t-dropped-one", True)
    other = library(external_key="lib-2", name="もう1つの図書館", address="茨城県土浦市中央2-2")
    days.run(source, [library(), other])
    first = dates(days.repo, "t-dropped-one", "lib-2")
    days.pass_one()
    days.run(source, [library()], body=b"v2")
    morning = days.pass_one()
    days.run(source, [library()], body=b"v2")
    assert dates(days.repo, "t-dropped-one", "lib-2") == first
    assert dates(days.repo, "t-dropped-one", "lib-1")[1] > morning


@dataclass
class UnreadableAdapter(FakeAdapter):
    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        raise PermanentExtractError("the page is too long")


def test_a_changed_page_nobody_could_read_checks_nothing_on_the_days_it_stays_the_same(days):
    source = spec("t-unreadable", True)
    days.run(source, [library()])
    first = dates(days.repo, "t-unreadable")
    for _ in range(2):
        days.pass_one()
        days.runner.run(UnreadableAdapter(source, [], body=b"v2"))
    assert dates(days.repo, "t-unreadable") == first


def test_only_the_pages_that_were_fetched_today_are_checked(days):
    urls = ("https://example.com/e/1.html", "https://example.com/e/2.html")
    second = upcoming_event(external_key=urls[1], source_url=urls[1], name="別の行事")
    adapter = KnownPagesAdapter(spec("t-pages", True), [upcoming_event(), second], listed=urls, alive=urls)
    days.runner.run(adapter)
    first = dates(days.repo, "t-pages", urls[1])
    morning = days.pass_one()
    days.runner.run(replace(adapter, alive=urls[:1]))
    assert dates(days.repo, "t-pages", urls[0])[1] > morning
    assert dates(days.repo, "t-pages", urls[1]) == first


def test_a_list_does_not_check_the_facts_of_a_hall_page_it_only_follows(days):
    days.run(HALLS, [parade(**SHOW)])
    days.run(FROM_A_LIST, [parade(**SHOW_IN_THE_LIST)])
    first = dates(days.repo, HALLS.slug, "parade")[1]
    days.pass_one()
    days.run(FROM_A_LIST, [parade(**SHOW_IN_THE_LIST)])
    assert dates(days.repo, HALLS.slug, "parade")[1] == first
    morning = days.pass_one()
    days.run(HALLS, [parade(**SHOW)])
    assert dates(days.repo, HALLS.slug, "parade")[1] > morning


@pytest.mark.parametrize("status", ["scheduled", "unknown"])
def test_a_hall_page_that_does_not_mention_what_a_list_called_off_neither_undoes_nor_checks_it(days, status):
    show = parade(**SHOW, event_status=status)
    days.run(HALLS, [show])
    days.run(FROM_A_LIST, [parade(**SHOW_IN_THE_LIST, event_status="cancelled")])
    first = dates(days.repo, HALLS.slug, "parade")[1]
    for body in (b"v1", b"v2", b"v2"):
        days.pass_one()
        days.run(HALLS, [show], body=body)
        e = entity(days.repo, HALLS.slug, "parade")
        assert (e["last_verified_at"], row(days.repo, STATUS, e["id"])["s"]) == (first, "cancelled")


def test_a_hall_that_takes_back_its_own_cancellation_puts_the_event_back_on(days):
    days.run(HALLS, [parade(**SHOW, event_status="cancelled")])
    days.run(FROM_A_LIST, [parade(**SHOW_IN_THE_LIST)])
    morning = days.pass_one()
    days.run(HALLS, [parade(**SHOW, event_status="unknown")], body=b"v2")
    e = entity(days.repo, HALLS.slug, "parade")
    assert (e["last_verified_at"] > morning, row(days.repo, STATUS, e["id"])["s"]) == (True, "unknown")


FIRST_AND_THEN = {
    "the list, then the hall": (FROM_A_LIST, HALLS),
    "the hall, then the list": (HALLS, FROM_A_LIST),
}


@pytest.mark.parametrize("order", FIRST_AND_THEN.values(), ids=FIRST_AND_THEN)
def test_an_event_two_sources_called_off_is_back_on_only_when_both_have_taken_it_back(days, order):
    def says(source, status: str, body: bytes) -> None:
        days.pass_one()
        shown = SHOW if source is HALLS else SHOW_IN_THE_LIST
        days.run(source, [parade(**shown, event_status=status)], body=body)

    def state() -> tuple[str, datetime]:
        e = entity(days.repo, HALLS.slug, "parade")
        return row(days.repo, STATUS, e["id"])["s"], e["last_verified_at"]

    for source in (HALLS, FROM_A_LIST):
        says(source, "unknown", b"v1")
    for source in order:
        says(source, "cancelled", b"v2")
    before = state()[1]
    for body in (b"v3", b"v3", b"v4"):
        says(HALLS, "unknown", body)
        assert state() == ("cancelled", before)
    says(FROM_A_LIST, "unknown", b"v3")
    says(HALLS, "unknown", b"v5")
    status, verified = state()
    assert (status, verified > before) == ("unknown", True)


def test_an_event_whose_page_cannot_be_read_is_checked_when_nothing_shown_came_from_that_page(days):
    source, key = spec("t-elsewhere", True), "https://example.com/e/1.html"
    listed = upcoming_event(flags=["page_unread"], venue_name="公民館")
    days.run(source, [listed])
    for body in (b"v2", b"v2"):
        morning = days.pass_one()
        days.run(source, [listed], body=body)
        assert dates(days.repo, "t-elsewhere", key)[1] > morning


def test_a_summary_its_source_no_longer_gives_stays_but_is_not_shown_as_checked(days):
    source = spec("t-outlived", True)
    days.run(source, [library(summary="市の表にあった説明")])
    first = dates(days.repo, "t-outlived")[1]
    for _ in range(2):
        days.pass_one()
        days.run(source, [library()], body=b"v2")
        e = entity(days.repo, "t-outlived", "lib-1")
        assert (e["summary"], e["last_verified_at"]) == ("市の表にあった説明", first)


def test_a_day_the_source_lists_twice_does_not_keep_the_event_from_being_checked(days):
    source = spec("t-day-twice", True)
    days.run(source, [parade(occurrences=[day(16), day(9), day(9)])])
    morning = days.pass_one()
    days.run(source, [])
    assert dates(days.repo, "t-day-twice", "parade")[1] > morning


def test_what_the_pipeline_adds_by_itself_does_not_make_the_source_disagree(days):
    source = spec("t-derived", True)
    walk = parade(name="冬の自然観察会", occurrences=[day(9), day(9, None), day(16)], summary=None)
    days.run(source, [unlocated(address=HERE), walk])
    assert locate_places(days.repo, POINTS) == 1
    classify_events(days.repo)
    days.repo.conn.execute(
        "update public.entities set field_origins = field_origins || %s, summary = '書き足した概要' where id = %s",
        (Jsonb({"summary": {"by": "ai"}}), entity(days.repo, "t-derived", "parade")["id"]),
    )
    morning = days.pass_one()
    days.run(source, [])
    for key in ("lib-1", "parade"):
        assert dates(days.repo, "t-derived", key)[1] > morning, key


def test_a_saved_read_that_no_longer_fits_the_record_checks_nothing_and_does_not_stop_the_others(days):
    source = spec("t-old-shape", True)
    other = library(external_key="lib-2", name="もう1つの図書館", address="茨城県土浦市中央2-2")
    days.run(source, [library(), other])
    first = dates(days.repo, "t-old-shape")[1]
    days.repo.conn.execute(
        "update public.extractions set output = output || %s where external_key = 'lib-1'",
        (Jsonb({"renamed_since": 1}),),
    )
    morning = days.pass_one()
    assert days.run(source, []).errors == 0
    assert dates(days.repo, "t-old-shape")[1] == first
    assert dates(days.repo, "t-old-shape", "lib-2")[1] > morning


def test_a_failure_while_comparing_is_recorded_and_the_page_still_counts_as_seen(days, monkeypatch):
    source = spec("t-compare-fails", True)
    days.run(source, [library()])
    first = dates(days.repo, "t-compare-fails")

    def broken(*args):
        days.repo.conn.execute("select 1 from public.no_such_table")

    monkeypatch.setattr(days.repo, "last_reads", broken)
    morning = days.pass_one()
    summary = days.run(source, [library()])
    assert (summary.status, summary.errors) == ("partial", 1)
    seen = "select s.last_seen_at as at, s.missed_count from public.entity_sources s where s.entity_id = %s"
    kept = row(days.repo, seen, entity(days.repo, "t-compare-fails", "lib-1")["id"])
    assert (kept["at"] > morning, kept["missed_count"]) == (True, 0)
    assert dates(days.repo, "t-compare-fails") == first
