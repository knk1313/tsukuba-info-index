import re
from pathlib import Path

import psycopg
import pytest

from tests import local_db

NOWHERE = "postgresql://postgres@127.0.0.1:1/postgres"
CI = (Path(__file__).parents[2] / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")


def test_skips_the_database_tests_on_a_machine_where_the_local_database_is_not_running(monkeypatch):
    monkeypatch.delenv("TEST_DATABASE_URL", raising=False)
    monkeypatch.setattr(local_db, "LOCAL_DB", NOWHERE)
    with pytest.raises(pytest.skip.Exception):
        local_db.connect_or_skip()


def test_fails_when_the_database_named_for_the_tests_cannot_be_reached_so_ci_never_passes_by_skipping(monkeypatch):
    monkeypatch.setenv("TEST_DATABASE_URL", NOWHERE)
    with pytest.raises(psycopg.OperationalError):
        local_db.connect_or_skip()


def test_ci_runs_both_kinds_of_database_tests_against_a_database_it_names():
    job = re.search(r"\n  database:\n(.+?)(?=\n  \S|\Z)", CI, re.DOTALL)
    assert job is not None
    steps = [step for step in ("supabase db start", "supabase test db", "uv run pytest -m db") if step in job[1]]
    assert steps == ["supabase db start", "supabase test db", "uv run pytest -m db"]
    assert f"TEST_DATABASE_URL: {local_db.LOCAL_DB}" in job[1]
