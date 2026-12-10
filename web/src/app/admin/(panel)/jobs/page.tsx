import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DataTable, StatusBadge, type DataTableColumn } from "@/components";
import { formatDateTime } from "@/components/format";
import { listJobs } from "@/lib/admin/queries";
import { JOB_STATUS } from "./status";
import { ADMIN_BREAKPOINT } from "../../breakpoint";

type Row = Awaited<ReturnType<typeof listJobs>>[number];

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
    { key: "status", header: "結果", cell: (r) => <StatusBadge {...(JOB_STATUS[r.status] ?? { label: r.status, tone: "info" })} /> },
    { key: "started", header: "開始", cell: (r) => <Link href={`/admin/jobs/${r.id}`}>{formatDateTime(r.started_at)}</Link> },
    { key: "fetched", header: "取得", cell: (r) => String(r.documents_fetched), align: "end", width: "5em" },
    { key: "changed", header: "変化", cell: (r) => String(r.documents_changed), align: "end", width: "5em" },
    { key: "records", header: "件数", cell: (r) => String(r.records_extracted), align: "end", width: "5em" },
    { key: "errors", header: "エラー", cell: (r) => String(r.error_count), align: "end", width: "5em" },
  ];
  return <DataTable breakpoint={ADMIN_BREAKPOINT} caption="最近の取得ジョブ" columns={columns} rows={rows} rowKey={(r) => r.id} empty="まだ取得していません。" />;
}
