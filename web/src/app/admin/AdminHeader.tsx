import { PendingButton } from "./PendingButton";
import Link from "next/link";

import { signOut } from "@/lib/admin/actions";
import { SITE } from "@/site";

export function AdminHeader({ email }: { email?: string | null }) {
  return (
    <header className="admin__header">
      <Link className="admin__brand" href="/admin">
        {`${SITE.name} 管理`}
      </Link>
      <Link className="admin__site" href="/">
        サイトを見る
      </Link>
      {email && (
        <form action={signOut} title={email}>
          <PendingButton variant="secondary" size="sm" pendingLabel="ログアウトしています…">
            ログアウト
          </PendingButton>
        </form>
      )}
    </header>
  );
}
