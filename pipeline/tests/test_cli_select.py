import pytest

from tsukuba_pipeline.cli import select_adapters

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


def test_offers_a_dedupe_command_that_rescans_saved_data(capsys):
    from tsukuba_pipeline.cli import main

    with pytest.raises(SystemExit) as exit_info:
        main(["dedupe", "--help"])
    assert exit_info.value.code == 0
    assert "重複" in capsys.readouterr().out
