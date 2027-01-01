import argparse
import logging
import sys
from contextlib import ExitStack
from datetime import date, datetime
from pathlib import Path

import httpx

from tsukuba_pipeline.adapters.ai_events import AI_EVENT_ADAPTERS
from tsukuba_pipeline.address_points import load_address_points
from tsukuba_pipeline.ai_usage import AIUsageLedger
from tsukuba_pipeline.config import load_settings
from tsukuba_pipeline.db import JST, Repository, connect, utcnow
from tsukuba_pipeline.extract_ai import AIBudget, ClaudePageModel
from tsukuba_pipeline.http import PoliteFetcher
from tsukuba_pipeline.offline_ai import (
    ExportPageModel,
    OfflineSummaryModel,
    ReplayPageModel,
    prepare_offline_directory,
)
from tsukuba_pipeline.registry import ALL_SLUGS, RULE_ADAPTERS, build_adapters
from tsukuba_pipeline.runner import (
    Runner,
    RunSummary,
    classify_events,
    expire_events,
    link_venues,
    locate_places,
    scan_duplicates,
)
from tsukuba_pipeline.storage import SupabaseStore
from tsukuba_pipeline.summarize import ClaudeSummaryModel


def japan_today(now: datetime) -> date:
    return now.astimezone(JST).date()


def select_adapters(adapters: dict, run_all: bool, source: str | None, exclude: list[str]) -> list:
    unknown = [slug for slug in exclude if slug not in adapters]
    if unknown:
        raise SystemExit(f"--exclude に知らない情報源があります: {', '.join(unknown)}")
    if not run_all:
        return [adapters[source]]
    return [adapter for slug, adapter in adapters.items() if slug not in exclude]


def exit_code(summaries: list[RunSummary]) -> int:
    broken = [summary for summary in summaries if summary.needs_attention]
    for summary in broken:
        print(
            f"::error::{summary.source}: うまく読めていない"
            f"（取得{summary.fetched}件、記録{summary.records}件、失敗{summary.errors}件）"
        )
    return 1 if broken else 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="pipeline", description="つくばについて: 情報源の取得と取り込み")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("sources", help="登録済みのアダプターを一覧する")
    sub.add_parser(
        "dedupe",
        help="保存済みのデータ全体を見直し、重複の候補を足す",
        description="保存済みのデータ全体を見直し、重複の候補を足す",
    )
    expire_help = "終了したイベントを公開から外し、新しい開催日が入ったイベントを公開に戻す"
    sub.add_parser("expire-events", help=expire_help, description=expire_help)
    classify_help = "カテゴリのないイベントに、名前からカテゴリを付ける"
    sub.add_parser("classify-events", help=classify_help, description=classify_help)
    locate_help = "位置のない場所に、住所から求めたおおよその位置を付ける"
    locate = sub.add_parser("locate-places", help=locate_help, description=locate_help)
    locate.add_argument("--points", type=Path, required=True, help="国土交通省の街区レベル位置参照情報（茨城県のCSV）")
    run = sub.add_parser("run", help="情報源を取得して取り込む")
    target = run.add_mutually_exclusive_group(required=True)
    target.add_argument("--source", choices=ALL_SLUGS)
    target.add_argument("--all", action="store_true")
    run.add_argument("--ai", action="store_true", help="AIで抽出する情報源も動かす（Claude APIを呼ぶ）")
    run.add_argument("--force", action="store_true", help="中身が前回と同じでも抽出し直す")
    run.add_argument(
        "--exclude",
        action="append",
        default=[],
        metavar="SOURCE",
        help="--all のときに外す情報源（くり返して指定できる）",
    )
    run.add_argument(
        "--ai-offline",
        choices=["export", "replay"],
        help="Claude APIを呼ばずに、ページの本文を書き出す（export）か、書き出した本文への回答を読み込む（replay）",
    )
    run.add_argument("--ai-dir", default="offline-ai", help="--ai-offline で使うディレクトリ")
    run.add_argument("--ai-label", default="claude-haiku-5-5 (Claude Code subagent)", help="replay で記録するモデル名")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)

    if args.command == "sources":
        for slug, adapter in sorted(RULE_ADAPTERS.items()):
            print(f"{slug}\trule\t{adapter.spec.name}")
        for adapter in AI_EVENT_ADAPTERS:
            print(f"{adapter.spec.slug}\tai\t{adapter.spec.name}")
        return 0

    settings = load_settings()
    if args.command == "dedupe":
        with connect(settings.database_url) as conn:
            added = scan_duplicates(Repository(conn))
        print(f"重複の候補を{added}件足した")
        return 0

    if args.command == "expire-events":
        now = utcnow()
        with connect(settings.database_url) as conn:
            archived, restored = expire_events(Repository(conn), japan_today(now), now)
        print(
            f"終了から30日を過ぎたイベントを{archived}件、公開から外した。公開から外していたイベントを{restored}件、公開に戻した"
        )
        return 0

    if args.command == "locate-places":
        with args.points.open(encoding="cp932", newline="") as file:
            points = load_address_points(file)
        with connect(settings.database_url) as conn:
            located = locate_places(Repository(conn), points)
        print(f"場所を{located}件、住所から位置を付け直した")
        return 0

    if args.command == "classify-events":
        with connect(settings.database_url) as conn:
            classified = classify_events(Repository(conn))
        print(f"イベントを{classified}件、名前と対象者からカテゴリに分けた")
        return 0

    with ExitStack() as stack:
        needs_ai = args.ai or args.source in {a.spec.slug for a in AI_EVENT_ADAPTERS}
        model = budget = summary_model = None
        if needs_ai and args.ai_offline:
            directory = Path(args.ai_dir)
            if args.ai_offline == "export":
                prepare_offline_directory(directory)
            exporting = args.ai_offline == "export"
            model = ExportPageModel(directory) if exporting else ReplayPageModel(directory, model=args.ai_label)
            summary_model = OfflineSummaryModel(directory)
            budget = AIBudget(limit=settings.ai_max_documents)
        elif needs_ai:
            import anthropic

            client = anthropic.Anthropic(max_retries=1, timeout=120)
            ledger_conn = connect(settings.database_url)
            ledger_conn.autocommit = True
            stack.callback(ledger_conn.close)
            budget = AIBudget(
                limit=settings.ai_max_documents,
                cost_limit_usd=settings.ai_max_cost_usd,
                daily_limit_usd=settings.ai_max_daily_cost_usd,
                ledger=AIUsageLedger(ledger_conn),
            )
            model = ClaudePageModel(client, settings.ai_model, budget=budget)
            summary_model = ClaudeSummaryModel(client, budget=budget)
        adapters = build_adapters(model, budget, summary_model)
        selected = select_adapters(adapters, args.all, args.source, args.exclude)
        with httpx.Client(timeout=60) as client, connect(settings.database_url) as conn:
            runner = Runner(
                repo=Repository(conn),
                fetcher=PoliteFetcher(client=client, user_agent=settings.user_agent),
                store=SupabaseStore(client, settings.supabase_url, settings.service_role_key),
                force=args.force,
            )
            summaries = []
            for adapter in selected:
                summary = runner.run(adapter)
                print(
                    f"{summary.source}: {summary.status} fetched={summary.fetched} changed={summary.changed} "
                    f"records={summary.records} created={summary.created} updated={summary.updated} "
                    f"unchanged={summary.unchanged} errors={summary.errors}"
                )
                summaries.append(summary)
            print(f"イベントを{link_venues(runner.repo)}件、会場の施設に結び付け直した")
        if budget is not None:
            print(f"AI documents used: {budget.used}/{budget.limit}, cost ${budget.spent_usd:.4f}")
        if isinstance(model, ExportPageModel):
            print(f"exported pages: {model.exported} -> {Path(args.ai_dir) / 'pending'}")
        if isinstance(summary_model, OfflineSummaryModel):
            print(f"exported summary pages: {summary_model.exported} -> {Path(args.ai_dir) / 'pending-summary'}")
        if isinstance(model, ReplayPageModel):
            print(f"pages without a response: {model.missing}")
        return exit_code(summaries)


if __name__ == "__main__":
    sys.exit(main())
