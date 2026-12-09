import { connection } from "next/server";
import { Suspense } from "react";
import { dashboardCounts } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/admin/session";
import { AdminHeader } from "../AdminHeader";
import { AdminNavCurrent } from "../AdminNavCurrent";

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="admin__single">
          <p className="admin__note">読み込んでいます</p>
        </div>
      }
    >
      <Panel>{children}</Panel>
    </Suspense>
  );
}

async function Panel({ children }: { children: React.ReactNode }) {
  await connection();
  const admin = await requireAdmin();
  const counts = await dashboardCounts();
  const items = [
    { id: "review", label: "確認待ち", href: "/admin", count: counts.openReviews },
    { id: "entities", label: "データ", href: "/admin/entities" },
    { id: "duplicates", label: "重複の候補", href: "/admin/duplicates", count: counts.pendingDuplicates },
    { id: "sources", label: "情報源", href: "/admin/sources" },
    { id: "jobs", label: "取得ジョブ", href: "/admin/jobs" },
    { id: "errors", label: "エラー（7日）", href: "/admin/errors", count: counts.recentErrors },
    { id: "history", label: "変更の履歴", href: "/admin/history" },
  ];
  return (
    <>
      <AdminHeader email={admin.email} />
      <div className="admin__body">
        <AdminNavCurrent items={items} />
        <main className="admin__main">{children}</main>
      </div>
    </>
  );
}
