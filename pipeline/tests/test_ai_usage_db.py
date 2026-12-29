from datetime import datetime, timedelta, timezone

import psycopg
import pytest

from tests.local_db import connect_or_skip
from tsukuba_pipeline.ai_usage import AIUsageLedger

pytestmark = pytest.mark.db

JST = timezone(timedelta(hours=9))


@pytest.fixture
def conn():
    connection = connect_or_skip()
    try:
        yield connection
    finally:
        connection.rollback()
        connection.close()


def test_the_ledger_sums_only_the_calls_made_since_midnight_in_japan(conn):
    today = datetime.now(JST).replace(hour=0, minute=0, second=0, microsecond=0)
    with conn.cursor() as cur:
        cur.execute("delete from public.ai_usage")
        cur.execute(
            "insert into public.ai_usage (used_at, model, input_tokens, output_tokens, cost_usd)"
            " values (%s, 'm', 1, 1, 9)",
            (today - timedelta(seconds=1),),
        )
    ledger = AIUsageLedger(conn)
    ledger.record("claude-haiku-5-5", 1000, 500, 0.25)
    ledger.record("claude-haiku-5-5", 2000, 0, 0.5)
    assert ledger.spent_today() == pytest.approx(0.75)


def test_the_usage_table_is_not_readable_with_the_public_key(conn):
    with conn.cursor() as cur:
        cur.execute("set local role anon")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            cur.execute("select count(*) from public.ai_usage")
