import { connection } from "next/server";
import { Suspense } from "react";
import { DataTable, StatusBadge, type DataTableColumn } from "@/components";
import { listSources } from "@/lib/admin/queries";

type Row = Awaited<ReturnType<typeof listSources>>[number];

const COMMERCIAL: Record<string, string> = { allowed: "可", not_allowed: "不可", unknown: "不明" };

export default function SourcesPage() {
  return (
    <>
      <h1 className="admin__title">情報源</h1>
      <p className="admin__note">
        情報源の追加と条件の変更は、パイプラインのコード（pipeline/src/tsukuba_pipeline/adapters/）で行います。許諾が要る、または商用利用の可否が分からない情報源は、取得できないようにDBで止めています。
      </p>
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
    { key: "name", header: "名前", cell: (r) => <a href={r.url}>{r.name}</a>, width: "30%" },
    { key: "method", header: "取得方法", cell: (r) => r.fetch_method },
    { key: "license", header: "ライセンス", cell: (r) => r.license },
    { key: "commercial", header: "商用", cell: (r) => COMMERCIAL[r.commercial_use] ?? r.commercial_use },
    { key: "permission", header: "許諾", cell: (r) => (r.permission_required ? "要" : "不要") },
    {
      key: "enabled",
      header: "取得",
      cell: (r) => <StatusBadge label={r.enabled ? "する" : "しない"} tone={r.enabled ? "success" : "muted"} />,
    },
    { key: "interval", header: "間隔", cell: (r) => String(r.fetch_interval) },
  ];
  return <DataTable caption="情報源の一覧" columns={columns} rows={rows} rowKey={(r) => r.id} empty="情報源はまだありません。" />;
}
