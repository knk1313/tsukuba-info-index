import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Alert, DataTable, Pagination, StatusBadge, type DataTableColumn } from "@/components";
import { formatDateTime } from "@/components/format";
import { listOpenReviews } from "@/lib/admin/queries";
import { KIND_LABELS, REVIEW_REASON_LABELS } from "@/lib/admin/view";
import type { EntityKind } from "@/lib/admin/changes";
import { NoticeAlert } from "../NoticeAlert";

const PAGE_SIZE = 50;

type Row = Awaited<ReturnType<typeof listOpenReviews>>["items"][number];

export default function ReviewListPage({ searchParams }: PageProps<"/admin">) {
  return (
    <>
      <h1 className="admin__title">確認待ち</h1>
      <Alert tone="info" title="取り込んだ値は、人が確かめてから公開します">
        AIで抽出したイベントと、公式サイトから取り込んだデータは、ここで確かめて承認すると公開されます。
      </Alert>
      <Suspense fallback={<p className="admin__note">読み込んでいます</p>}>
        <Reviews searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Reviews({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const { items, total } = await listOpenReviews(PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const columns: DataTableColumn<Row>[] = [
    { key: "name", header: "名称", cell: (r) => entityOf(r)?.name ?? "（不明）", width: "40%" },
    { key: "kind", header: "種類", cell: (r) => KIND_LABELS[entityOf(r)?.kind as EntityKind] ?? "" },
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
      <NoticeAlert params={params} />
      <p className="admin__note">{total}件</p>
      <DataTable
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
      <Pagination page={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} hrefFor={(p) => (p > 1 ? `/admin?page=${p}` : "/admin")} />
    </>
  );
}

function entityOf(row: Row): { name: string; kind: string } | null {
  const entity = row.entity as unknown;
  return (Array.isArray(entity) ? entity[0] : entity) as { name: string; kind: string } | null;
}
