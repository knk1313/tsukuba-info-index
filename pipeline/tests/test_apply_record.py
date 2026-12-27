from datetime import UTC, date, datetime
from unittest.mock import create_autospec

from tsukuba_pipeline.db import ExistingEntity, Repository
from tsukuba_pipeline.extract_ai import AIEventPage, AIEventStatus, AIOccurrence, EvidencedBool, EvidencedText, verify
from tsukuba_pipeline.http import PoliteFetcher
from tsukuba_pipeline.reconcile import snapshot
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


def apply(answer: AIEventPage, text: str = TEXT, corrected: dict | None = None) -> Repository:
    repo = create_autospec(Repository, instance=True)
    corrected = corrected or {}
    repo.find_by_source.return_value = ExistingEntity(
        id="e1",
        kind="event",
        status="published",
        field_origins={name: {"by": "human"} for name in corrected},
        snapshot=snapshot(read(page())) | corrected,
    )
    repo.city_places.return_value = []
    runner = Runner(repo=repo, fetcher=create_autospec(PoliteFetcher), store=create_autospec(RawStore), now=lambda: NOW)
    runner.apply_record(read(answer, text), "s1", "d1", "j1", False, "ai", RunSummary(source="ushiku-events"))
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
