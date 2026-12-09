import argparse
import sys

import httpx

from tsukuba_pipeline.config import load_settings
from tsukuba_pipeline.db import Repository, connect
from tsukuba_pipeline.http import PoliteFetcher
from tsukuba_pipeline.registry import ADAPTERS
from tsukuba_pipeline.runner import Runner
from tsukuba_pipeline.storage import SupabaseStore


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="pipeline", description="つくばについて: 情報源の取得と取り込み")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("sources", help="登録済みのアダプターを一覧する")
    run = sub.add_parser("run", help="情報源を取得して取り込む")
    target = run.add_mutually_exclusive_group(required=True)
    target.add_argument("--source", choices=sorted(ADAPTERS))
    target.add_argument("--all", action="store_true")
    run.add_argument("--force", action="store_true", help="中身が前回と同じでも抽出し直す")
    args = parser.parse_args(argv)

    if args.command == "sources":
        for slug, adapter in sorted(ADAPTERS.items()):
            print(f"{slug}\t{adapter.spec.fetch_method}\t{adapter.spec.name}")
        return 0

    settings = load_settings()
    adapters = list(ADAPTERS.values()) if args.all else [ADAPTERS[args.source]]
    with httpx.Client(timeout=60) as client, connect(settings.database_url) as conn:
        runner = Runner(
            repo=Repository(conn),
            fetcher=PoliteFetcher(client=client, user_agent=settings.user_agent),
            store=SupabaseStore(client, settings.supabase_url, settings.service_role_key),
            force=args.force,
        )
        failed = False
        for adapter in adapters:
            summary = runner.run(adapter)
            print(
                f"{summary.source}: {summary.status} fetched={summary.fetched} changed={summary.changed} "
                f"records={summary.records} created={summary.created} updated={summary.updated} "
                f"unchanged={summary.unchanged} errors={summary.errors}"
            )
            failed = failed or summary.status == "failed"
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
