import { connection } from "next/server";
import { Suspense } from "react";
import { RevisionTimeline } from "@/components";
import { listRecentRevisions } from "@/lib/admin/queries";
import { toRevision, type RevisionRow } from "@/lib/admin/view";

export default function HistoryPage() {
  return (
    <>
      <h1 className="admin__title">変更の履歴</h1>
      <Suspense fallback={<p className="admin__note">読み込んでいます</p>}>
        <History />
      </Suspense>
    </>
  );
}

async function History() {
  await connection();
  const rows = await listRecentRevisions();
  return (
    <RevisionTimeline
      title="最近の変更（100件）"
      revisions={rows.map((r) => toRevision(r as unknown as RevisionRow, (r.entity as unknown as { name: string } | null)?.name))}
    />
  );
}
