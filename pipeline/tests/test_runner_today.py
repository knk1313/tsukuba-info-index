import time
from datetime import datetime, timedelta, timezone
from unittest.mock import create_autospec

import pytest

from tsukuba_pipeline.db import Repository
from tsukuba_pipeline.http import PoliteFetcher
from tsukuba_pipeline.runner import Runner
from tsukuba_pipeline.storage import MemoryStore

JAPAN = timezone(timedelta(hours=9))
A_DAY_BEHIND_JAPAN = "XXX15"


@pytest.fixture
def server_a_day_behind_japan(monkeypatch):
    monkeypatch.setenv("TZ", A_DAY_BEHIND_JAPAN)
    time.tzset()
    yield
    monkeypatch.undo()
    time.tzset()


def test_events_are_read_with_the_day_in_japan_though_the_server_is_still_on_the_day_before(server_a_day_behind_japan):
    runner = Runner(repo=create_autospec(Repository), fetcher=create_autospec(PoliteFetcher), store=MemoryStore())
    before = datetime.now(JAPAN).date()
    today = runner.today()
    assert before <= today <= datetime.now(JAPAN).date()
