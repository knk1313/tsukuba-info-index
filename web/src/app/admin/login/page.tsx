import { Suspense } from "react";
import { FormField } from "@/components";
import { requestSignInLink } from "@/lib/admin/actions";
import { AdminHeader } from "../AdminHeader";
import { PendingButton } from "../PendingButton";
import { NoticeAlert } from "../NoticeAlert";

export default function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  return (
    <>
      <AdminHeader />
      <div className="admin__single">
        <main className="admin__main">
          <h1 className="admin__title">管理画面にログインする</h1>
          <Suspense fallback={null}>
            <LoginNotice searchParams={searchParams} />
          </Suspense>
          <form className="admin__form" action={requestSignInLink}>
            <FormField
              type="text"
              name="email"
              label="メールアドレス"
              required
              description="管理者として登録したメールアドレスに、ログインのリンクを送ります。"
            />
            <div className="admin__buttons">
              <PendingButton pendingLabel="送っています…">ログインのリンクを送る</PendingButton>
            </div>
          </form>
        </main>
      </div>
    </>
  );
}

async function LoginNotice({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <NoticeAlert params={await searchParams} />;
}
