import Link from "next/link";
import { Button } from "@/components";
import { signOut } from "@/lib/admin/actions";

export function AdminHeader({ email }: { email?: string | null }) {
  return (
    <header className="admin__header">
      <Link className="admin__brand" href="/admin">
        つくばについて 管理
      </Link>
      <Link className="admin__site" href="/">
        サイトを見る
      </Link>
      {email && (
        <form action={signOut} title={email}>
          <Button type="submit" variant="secondary" size="sm">
            ログアウト
          </Button>
        </form>
      )}
    </header>
  );
}
