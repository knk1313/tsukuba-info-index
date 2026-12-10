import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { DataTable, RevisionTimeline, StatusBadge, type DataTableColumn } from "@/components";
import { formatDateTime } from "@/components/format";
import { isUuid } from "@/lib/admin/ids";
import { getJob, listJobChanges } from "@/lib/admin/queries";
import { summarizeJobChanges, type JobCreatedItem, type JobRevisionRow } from "@/lib/admin/view";
import { JOB_STATUS } from "../status";
import { ADMIN_BREAKPOINT } from "../../../breakpoint";

export default function JobPage({ params }: PageProps<"/admin/jobs/[id]">) {
  return (
    <Suspense fallback={<p className="admin__note">読み込んでいます</p>}>
      <Job params={params} />
    </Suspense>
  );
}

async function Job({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [job, rows] = await Promise.all([getJob(id), listJobChanges(id)]);
  if (!job) notFound();
  const { created, changed } = summarizeJobChanges(rows as unknown as JobRevisionRow[]);
  const source = (job.source as unknown as { name: string } | null)?.name ?? "情報源";
  const status = JOB_STATUS[job.status] ?? { label: job.status, tone: "info" as const };
  const columns: DataTableColumn<JobCreatedItem>[] = [
    { key: "name", header: "名称", cell: (r) => <Link href={r.href}>{r.name}</Link>, width: "70%" },
    { key: "kind", header: "種類", cell: (r) => r.kind, width: "15%" },
    { key: "status", header: "状態", cell: (r) => r.status, width: "15%" },
  ];

  return (
    <>
      <p className="admin__crumb">
        <Link href="/admin/jobs">取得ジョブ</Link> / {source}
      </p>
      <h1 className="admin__title">{formatDateTime(job.started_at)}の取得</h1>
      <p className="admin__summary">
        <StatusBadge {...status} /> 取得した文書 {job.documents_fetched}件、変化した文書 {job.documents_changed}件、取り出した件数{" "}
        {job.records_extracted}件、エラー {job.error_count}件
      </p>
      <section className="admin__section">
        <RevisionTimeline title={`変わったもの（${changed.length}件）`} revisions={changed.map((c) => c.revision)} />
      </section>
      <section className="admin__section">
        <h2>新しく取り込んだもの（{created.length}件）</h2>
        <DataTable breakpoint={ADMIN_BREAKPOINT}
          caption="このジョブで新しく取り込んだもの"
          columns={columns}
          rows={created}
          rowKey={(r) => r.id}
          empty="このジョブで新しく取り込んだものはありません。"
        />
      </section>
    </>
  );
}
