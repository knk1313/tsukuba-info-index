from pathlib import Path

import pytest

from tsukuba_pipeline.cli import select_adapters
from tsukuba_pipeline.registry import RULE_ADAPTERS

ADAPTERS = {"ami-facilities": "A", "moriya-events": "M", "joso-facilities": "J"}


def test_runs_every_source_with_all():
    assert select_adapters(ADAPTERS, run_all=True, source=None, exclude=[]) == ["A", "M", "J"]


def test_skips_excluded_sources_with_all_so_the_schedule_can_leave_out_sources_it_cannot_reach():
    assert select_adapters(ADAPTERS, run_all=True, source=None, exclude=["ami-facilities", "joso-facilities"]) == ["M"]


def test_runs_one_named_source_even_when_it_is_excluded_since_naming_it_is_deliberate():
    assert select_adapters(ADAPTERS, run_all=False, source="ami-facilities", exclude=["ami-facilities"]) == ["A"]


def test_rejects_an_unknown_source_to_exclude_so_a_typo_does_not_silently_run_it():
    with pytest.raises(SystemExit, match="unknown-source"):
        select_adapters(ADAPTERS, run_all=True, source=None, exclude=["unknown-source"])


def test_the_schedule_leaves_out_only_known_sources_that_do_not_answer_github_so_one_of_them_cannot_fail_every_day():
    workflow = Path(__file__).parents[2] / ".github" / "workflows" / "pipeline.yml"
    words = workflow.read_text(encoding="utf-8").split()
    left_out = {slug for option, slug in zip(words, words[1:], strict=False) if option == "--exclude"}
    assert left_out == {"ami-facilities", "ami-spots", "joso-facilities", "shimotsuma-bloom"}
    assert left_out <= set(RULE_ADAPTERS)


def test_offers_a_dedupe_command_that_rescans_saved_data(capsys):
    from tsukuba_pipeline.cli import main

    with pytest.raises(SystemExit) as exit_info:
        main(["dedupe", "--help"])
    assert exit_info.value.code == 0
    assert "重複" in capsys.readouterr().out


def test_offers_a_command_that_takes_ended_events_off_the_site(capsys):
    from tsukuba_pipeline.cli import main

    with pytest.raises(SystemExit) as excinfo:
        main(["expire-events", "--help"])
    assert excinfo.value.code == 0
    assert "終了したイベント" in capsys.readouterr().out


def test_the_day_that_decides_whether_an_event_has_ended_is_the_date_in_japan_not_on_the_machine():
    from datetime import UTC, date, datetime

    from tsukuba_pipeline.cli import japan_today

    assert japan_today(datetime(2026, 12, 20, 15, 0, tzinfo=UTC)) == date(2026, 12, 21)
    assert japan_today(datetime(2026, 12, 20, 14, 59, tzinfo=UTC)) == date(2026, 12, 20)


def test_offers_a_command_that_gives_events_a_category_from_their_name(capsys):
    from tsukuba_pipeline.cli import main

    with pytest.raises(SystemExit) as excinfo:
        main(["classify-events", "--help"])
    assert excinfo.value.code == 0
    assert "カテゴリ" in capsys.readouterr().out
