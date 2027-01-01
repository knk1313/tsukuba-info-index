from tsukuba_pipeline.cli import exit_code
from tsukuba_pipeline.runner import RunSummary


def summary(**counts: int) -> RunSummary:
    return RunSummary(source="toride-events", **counts)


def test_stops_with_an_error_when_nothing_could_be_fetched_so_github_mails_the_owner():
    assert exit_code([summary(errors=1)]) == 1


def test_stops_with_an_error_when_every_page_was_fetched_but_none_could_be_read_as_when_the_ai_key_stops_working():
    assert summary(fetched=42, changed=42, errors=42).status == "partial"
    assert exit_code([summary(fetched=42, changed=42, errors=42)]) == 1


def test_stops_with_an_error_when_the_only_file_of_a_source_was_fetched_but_could_not_be_read():
    assert exit_code([summary(fetched=1, changed=1, errors=1)]) == 1


def test_stops_with_an_error_when_more_than_a_tenth_went_wrong_since_a_changed_layout_fails_page_by_page():
    assert exit_code([summary(fetched=40, changed=40, records=35, errors=5)]) == 1
    assert exit_code([summary(fetched=40, changed=40, records=36, errors=4)]) == 0


def test_does_not_call_the_owner_for_a_single_page_that_failed_even_where_a_city_lists_fewer_than_ten():
    assert exit_code([summary(fetched=7, errors=1)]) == 0
    assert exit_code([summary(fetched=7, errors=2)]) == 1


def test_does_not_call_the_owner_for_a_day_without_changes_or_a_source_that_has_nothing_to_read_out_of_season():
    assert exit_code([summary(fetched=42)]) == 0
    assert exit_code([summary()]) == 0


def test_one_broken_source_is_enough_and_the_others_are_not_blamed(capsys):
    broken = RunSummary(source="moriya-events", fetched=1, changed=1, errors=1)
    assert exit_code([summary(fetched=42), broken]) == 1
    out = capsys.readouterr().out
    assert out == "::error::moriya-events: うまく読めていない（取得1件、記録0件、失敗1件）\n"
