from datetime import UTC, date, datetime, time
from typing import Any
from unittest.mock import create_autospec

import pytest

from tsukuba_pipeline.adapters.base import EVENT_PICKS_SLUG, ExtractContext, standing
from tsukuba_pipeline.adapters.event_picks import EVENT_PICKS
from tsukuba_pipeline.db import ExistingEntity, Repository
from tsukuba_pipeline.http import PoliteFetcher
from tsukuba_pipeline.reconcile import fee_to_fill, plan_update, snapshot, stated
from tsukuba_pipeline.records import EventRecord, Occurrence
from tsukuba_pipeline.runner import Runner, RunSummary
from tsukuba_pipeline.storage import RawStore

TODAY = date(2026, 12, 30)
FEE = {"fee_text": "一般 3,500円", "is_free": False}
NO_FEE = {"fee_text": None, "is_free": None}
READ = {"by": "rule", "extraction_id": "x1"}
FILLED = {"by": "rule", "extraction_id": "x2", "filled_from": "hall", "filled_key": "e"}


def day(number: int, start: time | None = time(14, 0)) -> Occurrence:
    return Occurrence(starts_on=date(2027, 1, number), ends_on=date(2027, 1, number), start_time=start)


def event(**changes: Any) -> EventRecord:
    fields = {
        "external_key": "e",
        "source_url": "https://example.com/e",
        "name": "All that Music!（出演：トリオ）",
        "city_slug": "tsukuba",
        "venue_name": "つくばカピオ ホール",
        "occurrences": [day(13)],
    }
    return EventRecord(**(fields | changes))


def filled(record: EventRecord, shown: EventRecord, **origins: Any) -> dict[str, Any]:
    return fee_to_fill(record, "hall", snapshot(shown), origins, TODAY)


def test_an_event_shown_without_a_fee_takes_the_text_and_the_free_or_paid_mark_of_the_other_source_together():
    assert filled(event(**FEE), event()) == FEE
    unsure = {"fee_text": "無料（中学生以下）", "is_free": None}
    assert filled(event(**unsure), event()) == unsure


@pytest.mark.parametrize(
    "shown",
    [
        {"fee_text": "一般 3,000円", "is_free": False},
        {"fee_text": "無料（中学生以下）", "is_free": None},
        {"fee_text": None, "is_free": True},
    ],
    ids=["another price", "a text only", "a mark only"],
)
def test_a_fee_the_event_already_shows_even_in_part_is_never_mixed_with_the_one_of_the_other_source(shown):
    assert filled(event(**FEE), event(**shown), fee_text=READ, is_free=READ) == {}


@pytest.mark.parametrize("name", ["fee_text", "is_free"])
def test_a_fee_a_human_emptied_stays_empty(name):
    assert filled(event(**FEE), event(), **{name: {"by": "human"}}) == {}


def test_a_source_without_a_fee_fills_nothing():
    assert filled(event(), event()) == {}


def test_a_fee_of_one_day_is_not_given_to_an_event_that_has_other_days_ahead_too():
    assert filled(event(**FEE), event(occurrences=[day(13), day(20)])) == {}
    past = Occurrence(starts_on=date(2026, 12, 1), ends_on=date(2026, 12, 1))
    assert filled(event(**FEE), event(occurrences=[past, day(13)])) == FEE
    assert filled(event(**FEE, occurrences=[day(13), day(20)]), event(occurrences=[day(13, None), day(20)])) == FEE


def test_a_fee_of_one_showing_is_not_given_to_an_event_that_has_other_showings_the_same_day():
    matinee, evening = day(13, time(10, 0)), day(13, time(14, 0))
    assert filled(event(**FEE, occurrences=[evening]), event(occurrences=[matinee, evening])) == {}
    assert filled(event(**FEE, occurrences=[matinee, evening]), event(occurrences=[matinee, evening])) == FEE


def test_two_pages_of_the_other_source_for_one_event_do_not_take_turns_so_the_first_fee_stays():
    origins = {"fee_text": FILLED, "is_free": FILLED}
    for second in ({"fee_text": "一般 1,000円", "is_free": False}, NO_FEE):
        assert filled(event(**second, external_key="second"), event(**FEE), **origins) == {}


def test_a_fee_that_came_from_the_other_source_follows_its_changes_and_its_removal():
    origins = {"fee_text": FILLED, "is_free": FILLED}
    raised = {"fee_text": "一般 4,000円", "is_free": False}
    assert filled(event(**raised), event(**FEE), **origins) == raised
    assert filled(event(), event(**FEE), **origins) == NO_FEE
    assert filled(event(**FEE), event(**FEE), **origins) == {}


def test_a_fee_that_came_from_a_third_source_is_left_to_that_source():
    third = FILLED | {"filled_from": "list"}
    assert filled(event(fee_text="500円", is_free=False), event(**FEE), fee_text=third, is_free=third) == {}


@pytest.mark.parametrize("flag", ["page_unread", "evidence_mismatch:fee_text", "evidence_mismatch:is_free"])
def test_a_read_that_could_not_be_trusted_about_the_fee_neither_fills_it_nor_takes_it_away(flag):
    assert filled(event(**FEE, flags=[flag]), event()) == {}
    assert filled(event(flags=[flag]), event(**FEE), fee_text=FILLED, is_free=FILLED) == {}


def test_the_source_that_owns_the_page_does_not_erase_a_filled_fee_by_saying_nothing_but_replaces_it_with_its_own():
    origins = {"fee_text": FILLED, "is_free": FILLED}
    current = snapshot(event(**FEE))
    assert plan_update(current, stated(event()), origins).unchanged
    own = {"fee_text": "無料", "is_free": True}
    assert plan_update(current, stated(event(**own)), origins).updates == own
    unsure = {"fee_text": "一般 3,000円", "is_free": None}
    assert plan_update(current, stated(event(**unsure)), origins).updates == unsure


def test_the_source_that_owns_the_page_still_takes_away_a_fee_of_its_own():
    for origins in ({"fee_text": READ, "is_free": READ}, {"fee_text": READ, "is_free": FILLED}):
        assert plan_update(snapshot(event(**FEE)), stated(event()), origins).updates == NO_FEE


def test_a_free_or_paid_mark_that_was_filled_stays_when_a_human_corrected_only_the_text():
    origins = {"fee_text": {"by": "human"}, "is_free": FILLED}
    plan = plan_update(snapshot(event(**FEE)), stated(event()), origins)
    assert plan.updates == {}
    assert [change.field for change in plan.human_conflicts] == ["fee_text"]


def run(
    record: EventRecord,
    shown: EventRecord,
    rank: int,
    sources: list[str],
    linked: bool = False,
    origins: dict[str, Any] | None = None,
) -> tuple[Repository, RunSummary]:
    repo = create_autospec(Repository, instance=True)
    entity = ExistingEntity("e1", "event", "published", origins or {}, snapshot(shown))
    repo.find_by_source.return_value = entity if linked else None
    repo.public_events_on_the_same_day.return_value = [
        {
            "id": "e1",
            "name": shown.name,
            "venue_name": shown.venue_name,
            "official_url": shown.official_url,
            "sources": sources,
        }
    ]
    repo.load_snapshot.return_value = entity.snapshot
    repo.field_origins.return_value = entity.field_origins
    repo.entity_source_slugs.return_value = sources
    repo.city_places.return_value = []
    repo.insert_extraction.return_value = "x9"
    runner = Runner(
        repo=repo,
        fetcher=create_autospec(PoliteFetcher),
        store=create_autospec(RawStore),
        today=lambda: TODAY,
        now=lambda: datetime(2026, 12, 30, tzinfo=UTC),
    )
    summary = RunSummary(source="s")
    runner.apply_record(record, "hall", "d1", "j1", False, "rule", summary, rank=rank)
    return repo, summary


LISTED = event(name="All that Music!(2)(ゲスト:トリオ)", venue_name="つくばカピオホール", external_key="listed")


def test_the_fee_of_a_hall_reaches_the_page_the_list_brought_first_without_the_hall_taking_the_page_over():
    repo, summary = run(event(**FEE), LISTED, rank=1, sources=["a-list"])
    repo.fill_fee.assert_called_once_with("e1", FEE, "rule", "x9", "hall", "e")
    assert (summary.created, summary.updated, summary.unchanged) == (0, 1, 0)
    repo.add_entity_source.assert_not_called()
    repo.update_entity.assert_not_called()
    changes = repo.add_revision.call_args.args[3]
    assert {change.field: (change.before, change.after) for change in changes} == {
        "fee_text": (None, "一般 3,500円"),
        "is_free": (None, False),
    }
    repo.open_review.assert_called_once_with("e1", "important_change", "x9", {"fields": ["fee_text", "is_free"]})


def test_a_hall_with_nothing_to_add_leaves_no_trace_on_the_page_of_the_list():
    for record, shown in ((event(), LISTED), (event(**FEE), replace_fee(LISTED, "一般 3,000円"))):
        repo, summary = run(record, shown, rank=1, sources=["a-list"])
        assert (summary.updated, summary.unchanged) == (0, 1)
        repo.insert_extraction.assert_not_called()
        repo.fill_fee.assert_not_called()


def replace_fee(record: EventRecord, text: str) -> EventRecord:
    return record.model_copy(update={"fee_text": text, "is_free": False})


def test_the_fee_of_a_list_reaches_the_page_of_the_hall_when_the_hall_gives_none():
    repo, summary = run(
        replace_fee(LISTED, "500円"), event(), rank=0, sources=["tsukuba-cultural-foundation"], linked=True
    )
    repo.fill_fee.assert_called_once_with("e1", {"fee_text": "500円", "is_free": False}, "rule", "x9", "hall", "listed")
    assert (summary.updated, summary.unchanged) == (1, 0)


def test_no_fee_is_added_to_a_hand_checked_event_since_what_it_leaves_empty_could_not_be_confirmed():
    for rank in (0, 1):
        repo, summary = run(replace_fee(LISTED, "500円"), event(), rank=rank, sources=["event-picks"], linked=True)
        repo.fill_fee.assert_not_called()
        assert (summary.updated, summary.unchanged) == (0, 1)


def test_a_page_with_a_filled_fee_still_counts_as_checked_when_its_own_source_agrees_with_the_rest():
    origins = {"fee_text": FILLED, "is_free": FILLED}
    for flags in ([], ["page_unread"]):
        repo, _ = run(event(flags=flags), event(**FEE), rank=0, sources=["a-list"], linked=True, origins=origins)
        repo.update_entity.assert_not_called()
        assert repo.touch_fetched.call_args.kwargs["verified"] is True, flags


def test_a_filled_fee_becomes_the_own_fee_of_the_page_once_its_own_source_says_any_fee_even_the_same_one():
    origins = {"fee_text": FILLED, "is_free": FILLED}
    for own in (FEE, {"fee_text": FEE["fee_text"], "is_free": None}):
        repo, _ = run(event(**own), event(**FEE), rank=0, sources=["a-list"], linked=True, origins=origins)
        repo.own_fee.assert_called_once_with("e1", "rule", "x9")


@pytest.mark.parametrize(
    ("record", "origins"),
    [
        (event(), {"fee_text": FILLED, "is_free": FILLED}),
        (event(**FEE, flags=["evidence_mismatch:fee_text"]), {"fee_text": FILLED, "is_free": FILLED}),
        (event(**FEE), {"fee_text": READ, "is_free": READ}),
        (event(**FEE), {"fee_text": {"by": "human"}, "is_free": FILLED}),
    ],
    ids=["says nothing", "could not be trusted", "already its own", "corrected by a human"],
)
def test_a_fee_is_not_taken_over_when_its_own_source_gives_no_ground_for_it(record, origins):
    repo, _ = run(record, event(**FEE), rank=0, sources=["a-list"], linked=True, origins=origins)
    repo.own_fee.assert_not_called()


def the_sumo_tour_by_hand() -> EventRecord:
    [record] = [
        record
        for document in EVENT_PICKS.fetch(None)
        for record in EVENT_PICKS.extract(document, ExtractContext(TODAY))
        if record.external_key == "sumo-ami-tsuchiura-2027"
    ]
    return record


SUMO_ON_THE_SITE = EventRecord(
    external_key="0000011582",
    source_url="https://www.town.ami.lg.jp/promotion/0000011582.html",
    name="令和9年春巡業「大相撲阿見・土浦場所」",
    city_slug="tsuchiura",
    venue_name="霞ヶ浦文化体育会館",
    occurrences=[
        Occurrence(starts_on=date(2027, 4, 10), ends_on=date(2027, 4, 10), start_time=time(9, 0), end_time=time(14, 30))
    ],
)


def test_the_prices_on_the_flyer_of_the_sumo_tour_reach_the_page_of_the_town_which_has_them_only_in_a_pdf():
    repo, summary = run(
        the_sumo_tour_by_hand(), SUMO_ON_THE_SITE, rank=standing([EVENT_PICKS_SLUG]), sources=["ami-news"]
    )
    repo.fill_fee.assert_called_once()
    fee = repo.fill_fee.call_args.args[1]
    assert fee["is_free"] is False
    for words in ("18,000円", "33,000円", "15,000円", "7,000円", "20,000円", "1月9日10時から"):
        assert words in fee["fee_text"]
    assert (summary.created, summary.updated) == (0, 1)
    repo.add_entity_source.assert_not_called()
    repo.update_entity.assert_not_called()


def test_the_time_the_doors_of_the_sumo_tour_open_is_not_written_as_its_start():
    assert [o.start_time for o in the_sumo_tour_by_hand().occurrences] == [None]
