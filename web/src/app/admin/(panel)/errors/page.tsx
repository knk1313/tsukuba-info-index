import { connection } from "next/server";
import { Suspense } from "react";
import { DataTable, type DataTableColumn } from "@/components";
import { formatDateTime } from "@/components/format";
import { listErrors } from "@/lib/admin/queries";
import { ADMIN_BREAKPOINT } from "../../breakpoint";

type Row = Awaited<ReturnType<typeof listErrors>>[number];

const STAGES: Record<string, string> = { fetch: "取得", store: "保存", extract: "抽出", validate: "検証", reconcile: "照合" };

export default function ErrorsPage() {
  return (
    <>
      <h1 className="admin__title">エラー</h1>
      <Suspense fallback={<p className="admin__note">読み込んでいます</p>}>
        <Errors />
      </Suspense>
    </>
  );
}

async function Errors() {
  await connection();
  const rows = await listErrors();
  const columns: DataTableColumn<Row>[] = [
    { key: "at", header: "日時", cell: (r) => formatDateTime(r.created_at), width: "8em" },
    { key: "source", header: "情報源", cell: (r) => (r.source as unknown as { name: string } | null)?.name ?? "", width: "30%" },
    { key: "stage", header: "段階", cell: (r) => STAGES[r.stage] ?? r.stage, width: "6em" },
    { key: "message", header: "内容", cell: (r) => r.message, width: "30%" },
  ];
  return <DataTable breakpoint={ADMIN_BREAKPOINT} caption="最近のエラー" columns={columns} rows={rows} rowKey={(r) => r.id} empty="エラーはありません。" />;
}
