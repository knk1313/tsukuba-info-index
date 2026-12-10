import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Alert, Button, DataTable, FormField, Pagination, StatusBadge, type DataTableColumn } from "@/components";
import { formatDateTime } from "@/components/format";
import { approveReviewsForm } from "@/lib/admin/actions";
import type { EntityKind } from "@/lib/admin/changes";
import { listReviewSources, listReviews, type ReviewRow } from "@/lib/admin/queries";
import { KIND_LABELS, REVIEW_REASON_LABELS, bulkApprovable } from "@/lib/admin/view";
import { PendingButton } from "../PendingButton";
import { NoticeAlert } from "../NoticeAlert";
import { ADMIN_BREAKPOINT } from "../breakpoint";

const PAGE_SIZE = 50;
type Params = Record<string, string | string[] | undefined>;

function text(params: Params, name: string): string {
  const value = params[name];
  return typeof value === "string" ? value.slice(0, 60) : "";
}

export default function ReviewListPage({ searchParams }: PageProps<"/admin">) {
  return (
    <>
      <h1 className="admin__title">確認待ち</h1>
      <Alert tone="info" title="取り込んだデータは、ここで承認すると公開されます" />
      <Suspense fallback={<p className="admin__note">読み込んでいます</p>}>
        <Reviews searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Reviews({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const params = await searchParams;
  const filter = { reason: text(params, "reason"), kind: text(params, "kind"), source: text(params, "source") };
  const page = Math.max(1, Number(params.page) || 1);
  const [{ items, total }, sources, all] = await Promise.all([
    listReviews(filter, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    listReviewSources(),
    listReviews(filter, 500, 0),
  ]);
  const approvable = all.items.filter((r) => bulkApprovable(r.reason));
  const query = new URLSearchParams(Object.entries(filter).filter(([, v]) => v));
  const self = query.toString() ? `/admin?${query}` : "/admin";
  const columns: DataTableColumn<ReviewRow>[] = [
    { key: "name", header: "名称", cell: (r) => r.entity_name, width: "36%" },
    { key: "kind", header: "種類", cell: (r) => KIND_LABELS[r.entity_kind as EntityKind] ?? "" },
    { key: "source", header: "取り込み元", cell: (r) => r.source_name ?? "" },
    {
      key: "reason",
      header: "理由",
      cell: (r) => (
        <StatusBadge
          label={REVIEW_REASON_LABELS[r.reason] ?? r.reason}
          tone={r.reason === "new" ? "info" : r.reason === "duplicate" || r.reason === "stale" ? "warning" : "danger"}
        />
      ),
    },
    { key: "created_at", header: "取り込み日時", cell: (r) => formatDateTime(r.created_at), align: "end" },
  ];
  return (
    <>
      <NoticeAlert />
      <form className="admin__form" method="get" action="/admin">
        <div className="admin__row">
          <FormField
            type="select"
            name="source"
            label="取り込み元"
            defaultValue={filter.source}
            options={[
              { value: "", label: "すべて" },
              ...sources.map((s) => ({ value: s.slug, label: `${s.name}（${s.open_count}件）` })),
            ]}
          />
          <FormField
            type="select"
            name="reason"
            label="理由"
            defaultValue={filter.reason}
            options={[{ value: "", label: "すべて" }, ...Object.entries(REVIEW_REASON_LABELS).map(([value, label]) => ({ value, label }))]}
          />
          <FormField
            type="select"
            name="kind"
            label="種類"
            defaultValue={filter.kind}
            options={[{ value: "", label: "すべて" }, ...Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label }))]}
          />
        </div>
        <div className="admin__buttons">
          <Button type="submit" variant="secondary">
            絞り込む
          </Button>
          {query.toString() && (
            <Link className="admin__cancel" href="/admin">
              条件をクリア
            </Link>
          )}
        </div>
      </form>
      {approvable.length > 0 && (
        <form className="admin__decision" action={approveReviewsForm}>
          <input type="hidden" name="return_to" value={self} />
          {approvable.map((r) => (
            <input key={r.id} type="hidden" name="review_id" value={r.id} />
          ))}
          <p className="admin__note">
            絞り込んだ{all.total}件のうち、{approvable.length}件をまとめて承認できます。重複の疑い、重要な変更、根拠の不一致、必須の項目が空のものは、1件ずつ確かめるため含めません。
          </p>
          <div className="admin__buttons">
            <PendingButton>{approvable.length}件をまとめて承認する</PendingButton>
          </div>
        </form>
      )}
      <p className="admin__note">{total}件</p>
      <DataTable breakpoint={ADMIN_BREAKPOINT}
        caption="確認待ちの一覧"
        columns={columns}
        rows={items}
        rowKey={(r) => r.id}
        rowHref={(r) => `/admin/review/${r.id}`}
        empty={
          <>
            確認待ちはありません。<Link href="/admin/entities">データの一覧</Link>を見る。
          </>
        }
      />
      <Pagination
        page={page}
        totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        hrefFor={(p) => {
          const next = new URLSearchParams(query);
          if (p > 1) next.set("page", String(p));
          return next.toString() ? `/admin?${next}` : "/admin";
        }}
      />
    </>
  );
}
