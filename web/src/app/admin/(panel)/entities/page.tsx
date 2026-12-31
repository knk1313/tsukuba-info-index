import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Button, DataTable, FormField, Pagination, StatusBadge, type DataTableColumn } from "@/components";
import { formatDateTime } from "@/components/format";
import type { EntityKind } from "@/lib/admin/changes";
import { listEntities } from "@/lib/admin/queries";
import { KIND_LABELS, STATUS_LABELS, SUMMARY_FILTER_OPTIONS, parseSummaryFilter } from "@/lib/admin/view";
import { NoticeAlert } from "../../NoticeAlert";
import { ADMIN_BREAKPOINT } from "../../breakpoint";
import { SITE } from "@/site";

const PAGE_SIZE = 50;
type Row = Awaited<ReturnType<typeof listEntities>>["items"][number];
type Params = Record<string, string | string[] | undefined>;

const KIND_OPTIONS = [{ value: "", label: "すべて" }, ...Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label }))];
const STATUS_OPTIONS = [{ value: "", label: "すべて" }, ...Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }))];

export default function EntitiesPage({ searchParams }: PageProps<"/admin/entities">) {
  return (
    <>
      <h1 className="admin__title">データ</h1>
      <Suspense fallback={<p className="admin__note">読み込んでいます</p>}>
        <Entities searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function text(params: Params, name: string): string {
  const value = params[name];
  return typeof value === "string" ? value : "";
}

async function Entities({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const params = await searchParams;
  const summary = parseSummaryFilter(text(params, "summary"));
  const filter = {
    kind: text(params, "kind"),
    status: text(params, "status"),
    summary: summary ?? "",
    q: text(params, "q").slice(0, 100),
  };
  const page = Math.max(1, Number(params.page) || 1);
  const { items, total } = await listEntities(
    {
      kind: filter.kind || undefined,
      status: filter.status || undefined,
      summary,
      q: filter.q || undefined,
    },
    PAGE_SIZE,
    (page - 1) * PAGE_SIZE,
  );
  const columns: DataTableColumn<Row>[] = [
    { key: "name", header: "名称", cell: (r) => r.name, width: "38%" },
    { key: "kind", header: "種類", cell: (r) => KIND_LABELS[r.kind as EntityKind] },
    {
      key: "status",
      header: "状態",
      cell: (r) => (
        <StatusBadge
          label={STATUS_LABELS[r.status] ?? r.status}
          tone={r.status === "published" ? "success" : r.status === "archived" ? "muted" : r.status === "stale" ? "warning" : "info"}
        />
      ),
    },
    { key: "city", header: SITE.regionWord, cell: (r) => (r.city as unknown as { name: string } | null)?.name ?? "" },
    { key: "verified", header: "最終確認", cell: (r) => (r.last_verified_at ? formatDateTime(r.last_verified_at) : "未確認"), align: "end" },
  ];
  const query = new URLSearchParams(Object.entries(filter).filter(([, v]) => v));
  return (
    <>
      <NoticeAlert />
      <form className="admin__form" method="get" action="/admin/entities">
        <div className="admin__row">
          <FormField type="select" name="kind" label="種類" options={KIND_OPTIONS} defaultValue={filter.kind} />
          <FormField type="select" name="status" label="状態" options={STATUS_OPTIONS} defaultValue={filter.status} />
          <FormField type="select" name="summary" label="概要" options={SUMMARY_FILTER_OPTIONS} defaultValue={filter.summary} />
        </div>
        <FormField type="text" name="q" label="名称で探す" defaultValue={filter.q} />
        <div className="admin__buttons">
          <Button type="submit" variant="secondary">絞り込む</Button>
          <Link className="admin__cancel" href="/admin/entities/new">
            新しく登録する
          </Link>
        </div>
      </form>
      <p className="admin__note">{total}件</p>
      <DataTable breakpoint={ADMIN_BREAKPOINT}
        caption="データの一覧"
        columns={columns}
        rows={items}
        rowKey={(r) => r.id}
        rowHref={(r) => `/admin/entities/${r.public_id}`}
        empty="条件に合うデータはありません。"
      />
      <Pagination
        page={page}
        totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        hrefFor={(p) => {
          const next = new URLSearchParams(query);
          if (p > 1) next.set("page", String(p));
          const qs = next.toString();
          return qs ? `/admin/entities?${qs}` : "/admin/entities";
        }}
      />
    </>
  );
}
