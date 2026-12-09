import { connection } from "next/server";
import { Suspense } from "react";
import { DataTable, StatusBadge, type DataTableColumn } from "@/components";
import { formatDateTime } from "@/components/format";
import { listJobs } from "@/lib/admin/queries";

type Row = Awaited<ReturnType<typeof listJobs>>[number];

const STATUS: Record<string, { label: string; tone: "success" | "warning" | "danger" | "info" }> = {
  succeeded: { label: "成功", tone: "success" },
  partial: { label: "一部失敗", tone: "warning" },
  failed: { label: "失敗", tone: "danger" },
  running: { label: "実行中", tone: "info" },
};

export default function JobsPage() {
  return (
    <>
      <h1 className="admin__title">取得ジョブ</h1>
      <Suspense fallback={<p className="admin__note">読み込んでいます</p>}>
        <Jobs />
      </Suspense>
    </>
  );
}

async function Jobs() {
  await connection();
  const rows = await listJobs();
  const columns: DataTableColumn<Row>[] = [
    { key: "source", header: "情報源", cell: (r) => (r.source as unknown as { name: string } | null)?.name ?? "", width: "30%" },
    { key: "status", header: "結果", cell: (r) => <StatusBadge {...(STATUS[r.status] ?? { label: r.status, tone: "info" })} /> },
    { key: "started", header: "開始", cell: (r) => formatDateTime(r.started_at) },
    { key: "fetched", header: "取得", cell: (r) => String(r.documents_fetched), align: "end" },
    { key: "changed", header: "変化", cell: (r) => String(r.documents_changed), align: "end" },
    { key: "records", header: "件数", cell: (r) => String(r.records_extracted), align: "end" },
    { key: "errors", header: "エラー", cell: (r) => String(r.error_count), align: "end" },
  ];
  return <DataTable caption="最近の取得ジョブ" columns={columns} rows={rows} rowKey={(r) => r.id} empty="まだ取得していません。" />;
}
