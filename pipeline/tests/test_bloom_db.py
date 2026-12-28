import os
from dataclasses import dataclass, field, replace
from datetime import UTC, date, datetime

import psycopg
import pytest

from tsukuba_pipeline.adapters.base import BloomReports
from tsukuba_pipeline.adapters.bloom import RYUGASAKI_BLOOM
from tsukuba_pipeline.db import Repository, connect
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.records import BloomRecord
from tsukuba_pipeline.runner import Runner
from tsukuba_pipeline.storage import MemoryStore

pytestmark = pytest.mark.db

LOCAL_DB = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"


class RolledBackRepository(Repository):
    def commit(self) -> None:
        pass


@pytest.fixture
def repo():
    try:
        conn = connect(os.environ.get("TEST_DATABASE_URL", LOCAL_DB))
    except psycopg.OperationalError:
        pytest.skip("local Supabase database is not running (supabase start)")
    try:
        yield RolledBackRepository(conn)
    finally:
        conn.rollback()
        conn.close()


@dataclass
class Pages:
    spec = replace(RYUGASAKI_BLOOM.spec, slug="bloom-test")
    records: list[BloomRecord] = field(default_factory=list)
    body: bytes = b"1"

    def fetch(self, fetcher):
        return [FetchResult("https://example.com/bloom", 200, "application/json", self.body)]

    def extract(self, document, context):
        return BloomReports(self.records, since=min(record.observed_on for record in self.records))


def report(**over) -> BloomRecord:
    values = {
        "guide": "sakura",
        "spot": "hannyain",
        "observed_on": date(2027, 3, 26),
        "stage": "opening",
        "words": "3分咲き",
        "source_url": "https://example.com/bloom",
    }
    return BloomRecord(**(values | over))


def run(repo: Repository, records: list[BloomRecord], body: bytes):
    runner = Runner(repo, fetcher=None, store=MemoryStore(), now=lambda: datetime.now(UTC))
    return runner.run(Pages(records=records, body=body))


def saved(repo: Repository) -> list[tuple]:
    rows = repo._all(
        "select b.observed_on, b.variety, b.stage, b.words from public.bloom_reports b "
        "join public.sources s on s.id = b.source_id where s.slug = 'bloom-test' and b.withdrawn_at is null "
        "order by b.observed_on, b.variety"
    )
    return [(row["observed_on"], row["variety"], row["stage"], row["words"]) for row in rows]


def test_keeps_the_reports_of_earlier_days_since_the_city_writes_over_its_own_table(repo):
    run(repo, [report()], b"1")
    run(repo, [report(observed_on=date(2027, 4, 1), stage="peak", words="満開")], b"2")
    assert [day for day, *_ in saved(repo)] == [date(2027, 3, 26), date(2027, 4, 1)]


def test_follows_a_correction_of_the_same_day_instead_of_adding_a_second_report(repo):
    assert run(repo, [report()], b"1").created == 1
    assert run(repo, [report()], b"2").unchanged == 1
    assert run(repo, [report(stage="peak", words="満開")], b"3").updated == 1
    assert saved(repo) == [(date(2027, 3, 26), None, "peak", "満開")]


def test_hides_a_report_that_the_city_withdrew_or_dated_anew_since_it_would_colour_the_map_for_a_week(repo):
    first, wrong = report(), report(observed_on=date(2027, 4, 5), stage="peak", words="満開")
    run(repo, [first, wrong], b"1")
    run(repo, [first, report(observed_on=date(2027, 4, 3), stage="peak", words="満開")], b"2")
    assert [day for day, *_ in saved(repo)] == [date(2027, 3, 26), date(2027, 4, 3)]


def test_brings_a_hidden_report_back_when_the_page_has_it_again_so_a_typing_mistake_in_a_day_loses_nothing(repo):
    run(repo, [report(observed_on=date(2027, 4, 1))], b"1")
    run(repo, [report(observed_on=date(2027, 3, 1))], b"2")
    assert [day for day, *_ in saved(repo)] == [date(2027, 3, 1)]
    run(repo, [report(observed_on=date(2027, 4, 1))], b"3")
    assert [day for day, *_ in saved(repo)] == [date(2027, 3, 1), date(2027, 4, 1)]


def test_a_report_that_cannot_be_saved_is_an_error_and_the_same_page_is_read_again_the_next_day(repo):
    failed = run(repo, [report(source_url="not a page"), report(variety="枝垂れ桜")], b"1")
    assert (failed.errors, failed.created, failed.status) == (1, 1, "partial")
    assert run(repo, [report(), report(variety="枝垂れ桜")], b"1").created == 1


def test_never_makes_an_event_or_a_place_out_of_a_report(repo):
    before = repo._one("select count(*) as n from public.entities")
    run(repo, [report()], b"1")
    assert repo._one("select count(*) as n from public.entities") == before
