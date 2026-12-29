import os

import psycopg
import pytest

from tsukuba_pipeline.db import connect

LOCAL_DB = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"


def connect_or_skip() -> psycopg.Connection:
    named = os.environ.get("TEST_DATABASE_URL")
    try:
        return connect(named or LOCAL_DB)
    except psycopg.OperationalError:
        if named:
            raise
        pytest.skip("local Supabase database is not running (supabase start)")
