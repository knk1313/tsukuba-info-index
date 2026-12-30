from datetime import UTC, date, datetime
from unittest.mock import create_autospec

from tsukuba_pipeline.db import ExistingEntity, Repository
from tsukuba_pipeline.extract_ai import AIEventPage, AIEventStatus, AIOccurrence, EvidencedBool, EvidencedText, verify
from tsukuba_pipeline.http import PoliteFetcher
from tsukuba_pipeline.reconcile import snapshot
from tsukuba_pipeline.records import Occurrence
from tsukuba_pipeline.runner import Runner, RunSummary
from tsukuba_pipeline.storage import RawStore

NOW = datetime(2026, 12, 25, 5, 0, tzinfo=UTC)
TODAY = date(2026, 12, 25)
URL = "https://www.city.ushiku.lg.jp/page1.html"
TEXT = "新春書き初め大会 日時 1月10日(日) 午前10時から 会場 中央生涯学習センター 参加費 無料"


def fact(value: str | None, evidence: str | None = None) -> EvidencedText:
    return EvidencedText(value=value, evidence=evidence or value)


def page(date_evidence: str = "1月10日(日)", venue_evidence: str = "中央生涯学習センター", **changes) -> AIEventPage:
    fields = {
        "is_event": True,
        "is_event_reason": "催しの案内",
        "name": fact("新春書き初め大会"),
        "occurrences": [
            AIOccurrence(
                starts_on="2027-01-10", ends_on="2027-01-10", start_time="10:00", end_time=None, evidence=date_evidence
            )
        ],
        "event_status": AIEventStatus(value="scheduled", evidence=None),
        "venue_name": fact("中央生涯学習センター", venue_evidence),
        "address": fact(None),
        "fee_text": fact("無料"),
        "is_free": EvidencedBool(value=True, evidence="無料"),
        "organizer_name": fact(None),
        "application_url": fact(None),
    }
    return AIEventPage(**(fields | changes))


def read(answer: AIEventPage, text: str = TEXT):
    record = verify(answer, text, URL, "ushiku", TODAY).record
    assert record is not None
    return record


READ = {"by": "ai", "extraction_id": "x1"}


def apply(
    answer: AIEventPage, text: str = TEXT, corrected: dict | None = None, published: dict | None = None, **given
) -> Repository:
    repo = create_autospec(Repository, instance=True)
    corrected = corrected or {}
    repo.find_by_source.return_value = ExistingEntity(
        id="e1",
        kind="event",
        status="published",
        field_origins={name: READ for name in published or {}} | {name: {"by": "human"} for name in corrected},
        snapshot=snapshot(read(page())) | (published or {}) | corrected,
    )
    repo.city_places.return_value = []
    repo.entity_source_slugs.return_value = []
    runner = Runner(repo=repo, fetcher=create_autospec(PoliteFetcher), store=create_autospec(RawStore), now=lambda: NOW)
    record = read(answer, text).model_copy(update=given)
    runner.apply_record(record, "s1", "d1", "j1", False, "ai", RunSummary(source="ushiku-events"))
    return repo


def updated(repo: Repository) -> dict:
    return repo.update_entity.call_args.args[2] if repo.update_entity.called else {}


def test_dates_and_venue_whose_quotes_are_not_on_the_page_do_not_erase_the_published_ones():
    repo = apply(page(date_evidence="2027年1月10日 日曜日", venue_evidence="会場は中央生涯学習センター"))
    assert updated(repo) == {}
    repo.unlink_event_place.assert_not_called()


def test_an_event_whose_facts_could_not_be_checked_is_not_marked_as_checked_today_and_the_reason_is_recorded():
    repo = apply(page(date_evidence="2027年1月10日 日曜日"))
    assert repo.touch_fetched.call_args.kwargs["verified"] is False
    repo.open_review.assert_called_once_with(
        "e1", "evidence_mismatch", repo.insert_extraction.return_value, {"fields": ["occurrences"]}
    )
    assert apply(page()).touch_fetched.call_args.kwargs["verified"] is True


def test_an_event_that_takes_over_a_new_value_is_checked_today_only_when_everything_else_was_checked_too():
    fee = {"fee_text": fact("500円"), "is_free": EvidencedBool(value=False, evidence="500円")}
    text = TEXT.replace("無料", "500円")

    def checked(answer: AIEventPage, **given) -> bool:
        return apply(answer, text, **given).update_entity.call_args.kwargs["verified"]

    assert checked(page(**fee)) is True
    assert checked(page(date_evidence="2027年1月10日 日曜日", **fee)) is False
    assert checked(page(**fee), corrected={"venue_name": "三日月橋生涯学習センター"}) is False
    assert checked(page(**fee), flags=["summary_rejected:style"]) is False
    assert checked(page(**fee), flags=["page_unread"], venue_name="三日月橋生涯学習センター") is False


def test_a_read_that_changes_nothing_because_a_part_was_refused_or_unread_is_not_a_check():
    assert apply(page()).touch_fetched.call_args.kwargs["verified"] is True
    for flag in ("summary_rejected:style", "page_unread"):
        assert apply(page(), flags=[flag]).touch_fetched.call_args.kwargs["verified"] is False, flag


def test_hours_of_the_days_ahead_stay_and_are_not_a_check_when_their_page_was_not_read_after_a_day_has_passed():
    def held_on(day: str) -> dict:
        return {"starts_on": day, "ends_on": day, "start_time": "10:00:00", "end_time": None}

    unread = {"occurrences": [Occurrence(starts_on=date(2099, 1, 10), ends_on=date(2099, 1, 10))]}
    shown = {"occurrences": [held_on("2020-01-10"), held_on("2099-01-10")]}
    repo = apply(page(), published=shown, flags=["page_unread", "hours_unread"], **unread)
    assert (updated(repo), repo.touch_fetched.call_args.kwargs["verified"]) == ({}, False)
    assert "occurrences" in updated(apply(page(), published=shown, flags=["page_unread"], **unread))


def test_a_summary_or_an_audience_kept_from_an_older_read_is_not_a_check_but_one_added_by_hand_does_not_matter():
    for kept in ({"summary": "前の版の概要"}, {"audiences": ["親子"]}):
        assert apply(page(), published=kept).touch_fetched.call_args.kwargs["verified"] is False, kept
        assert apply(page(), corrected=kept).touch_fetched.call_args.kwargs["verified"] is True, kept


def test_an_event_is_not_checked_when_a_status_or_one_of_its_days_could_not_be_found_on_the_page():
    called_off = page(event_status=AIEventStatus(value="cancelled", evidence="中止します"))
    second = AIOccurrence(
        starts_on="2027-01-17", ends_on="2027-01-17", start_time="10:00", end_time=None, evidence="1月17日(日)"
    )
    two_days = page(occurrences=[*page().occurrences, second])
    for answer, before in ((called_off, {"event_status": "cancelled"}), (two_days, {"fee_text": "500円"})):
        assert apply(answer, published=before).update_entity.call_args.kwargs["verified"] is False, before


def test_an_organizer_that_could_not_be_found_does_not_matter_since_it_is_not_shown():
    repo = apply(page(organizer_name=fact("牛久市教育委員会")))
    assert repo.touch_fetched.call_args.kwargs["verified"] is True


def test_the_facts_that_were_checked_are_still_updated_when_the_date_was_not():
    text = TEXT.replace("中央生涯学習センター", "三日月橋生涯学習センター")
    moved = page(date_evidence="2027年1月10日 日曜日", venue_name=fact("三日月橋生涯学習センター"))
    assert updated(apply(moved, text)) == {"venue_name": "三日月橋生涯学習センター"}


def test_a_kept_venue_can_still_be_searched_and_linked_after_another_fact_changes():
    text = TEXT.replace("無料", "500円")
    repo = apply(
        page(
            venue_evidence="会場は中央生涯学習センター",
            fee_text=fact("500円"),
            is_free=EvidencedBool(value=False, evidence="500円"),
        ),
        text,
    )
    assert updated(repo) == {"fee_text": "500円", "is_free": False}
    assert repo.update_entity.call_args.args[1].venue_name == "中央生涯学習センター"


def test_dates_the_page_no_longer_states_are_still_removed():
    assert updated(apply(page(occurrences=[]))) == {"occurrences": []}


def test_a_venue_an_admin_corrected_is_the_one_searched_and_linked_when_another_fact_changes():
    fee = {"fee_text": fact("500円"), "is_free": EvidencedBool(value=False, evidence="500円")}
    repo = apply(page(**fee), TEXT.replace("無料", "500円"), corrected={"venue_name": "三日月橋生涯学習センター"})
    assert updated(repo) == {"fee_text": "500円", "is_free": False}
    assert repo.update_entity.call_args.args[1].venue_name == "三日月橋生涯学習センター"


def test_an_event_moves_to_the_city_its_newly_read_address_names():
    text = f"{TEXT} 住所 土浦市大和町1-1"
    changes = updated(apply(page(address=fact("土浦市大和町1-1")), text))
    assert changes == {"city_slug": "tsuchiura", "address": "土浦市大和町1-1"}


def reread_after_moving_to_tsuchiura(answer: AIEventPage, text: str = TEXT, city: str = "tsuchiura") -> Repository:
    return apply(answer, text, published={"address": "土浦市大和町1-1", "city_slug": city})


def test_an_event_does_not_fall_back_to_the_city_of_the_source_when_the_address_that_moved_it_could_not_be_checked():
    repo = reread_after_moving_to_tsuchiura(page(address=fact("土浦市大和町1-1", "住所は土浦市大和町1-1")))
    assert updated(repo) == {}
    repo.city_places.assert_called_once_with("tsuchiura")


def test_an_event_whose_page_no_longer_names_the_other_city_returns_to_the_city_of_the_source():
    assert updated(reread_after_moving_to_tsuchiura(page())) == {"address": None, "city_slug": "ushiku"}


def test_a_checked_address_still_moves_the_event_when_the_venue_could_not_be_checked():
    answer = page(venue_evidence="会場は中央生涯学習センター", address=fact("土浦市大和町1-1"))
    repo = reread_after_moving_to_tsuchiura(answer, f"{TEXT} 住所 土浦市大和町1-1", city="ushiku")
    assert updated(repo) == {"city_slug": "tsuchiura"}


def test_a_new_address_and_a_kept_venue_in_two_other_cities_return_the_event_to_the_city_of_the_source():
    published = {"venue_name": "取手市民会館", "city_slug": "toride"}
    answer = page(venue_evidence="会場は中央生涯学習センター", address=fact("土浦市大和町1-1"))
    repo = apply(answer, f"{TEXT} 住所 土浦市大和町1-1", published=published)
    assert updated(repo) == {"address": "土浦市大和町1-1", "city_slug": "ushiku"}
    repo.city_places.assert_called_once_with("ushiku")


def test_the_city_of_the_source_is_only_used_to_decide_and_is_never_written_down():
    record = read(page(address=fact("土浦市大和町1-1")), f"{TEXT} 住所 土浦市大和町1-1")
    assert (record.source_city_slug, record.city_slug) == ("ushiku", "tsuchiura")
    assert "source_city_slug" not in record.model_dump()


def test_a_city_an_admin_chose_is_not_changed_by_the_address():
    repo = apply(page(address=fact("土浦市大和町1-1")), f"{TEXT} 住所 土浦市大和町1-1", corrected={"city_slug": "ami"})
    assert updated(repo) == {"address": "土浦市大和町1-1"}


def test_a_venue_only_the_page_gives_stays_searched_linked_and_in_its_city_on_a_day_the_page_was_not_read():
    published = {"venue_name": "取手市民会館", "city_slug": "toride"}
    repo = apply(page(occurrences=[]), published=published, venue_name=None, flags=["page_unread"])
    assert updated(repo) == {"occurrences": []}
    kept = repo.update_entity.call_args.args[1]
    assert (kept.venue_name, kept.city_slug) == ("取手市民会館", "toride")
    repo.unlink_event_place.assert_not_called()


def test_a_venue_a_read_page_no_longer_names_is_removed_and_the_event_returns_to_the_city_of_the_source():
    published = {"venue_name": "取手市民会館", "city_slug": "toride"}
    repo = apply(page(), published=published, venue_name=None, flags=["page_read"])
    assert updated(repo) == {"venue_name": None, "city_slug": "ushiku"}
    repo.unlink_event_place.assert_called_once_with("e1")
