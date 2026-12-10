import { connection } from "next/server";
import { Suspense } from "react";
import { DataTable, StatusBadge, type DataTableColumn } from "@/components";
import { listSources } from "@/lib/admin/queries";
import { AdminExternalLink } from "../../AdminExternalLink";
import { intervalLabel, licenseLabel } from "@/lib/admin/view";
import { ADMIN_BREAKPOINT } from "../../breakpoint";

type Row = Awaited<ReturnType<typeof listSources>>[number];

const COMMERCIAL: Record<string, string> = { allowed: "可", not_allowed: "不可", unknown: "不明" };

export default function SourcesPage() {
  return (
    <>
      <h1 className="admin__title">情報源</h1>
      <Suspense fallback={<p className="admin__note">読み込んでいます</p>}>
        <Sources />
      </Suspense>
    </>
  );
}

async function Sources() {
  await connection();
  const rows = await listSources();
  const columns: DataTableColumn<Row>[] = [
    { key: "name", header: "名前", cell: (r) => <AdminExternalLink href={r.url}>{r.name}</AdminExternalLink>, width: "30%" },
    { key: "method", header: "取得方法", cell: (r) => r.fetch_method },
    { key: "license", header: "ライセンス", cell: (r) => licenseLabel(r.license) },
    { key: "commercial", header: "商用", cell: (r) => COMMERCIAL[r.commercial_use] ?? r.commercial_use },
    { key: "permission", header: "許諾", cell: (r) => (r.permission_required ? "要" : "不要") },
    {
      key: "enabled",
      header: "取得",
      cell: (r) => <StatusBadge label={r.enabled ? "する" : "しない"} tone={r.enabled ? "success" : "muted"} />,
    },
    { key: "interval", header: "間隔", cell: (r) => intervalLabel(String(r.fetch_interval)) },
  ];
  return <DataTable breakpoint={ADMIN_BREAKPOINT} caption="情報源の一覧" columns={columns} rows={rows} rowKey={(r) => r.id} empty="情報源はまだありません。" />;
}
