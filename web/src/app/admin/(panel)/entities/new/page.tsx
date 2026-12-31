import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Button, FormField } from "@/components";
import { createEntityForm } from "@/lib/admin/actions";
import type { EntityKind } from "@/lib/admin/changes";
import { listOptions } from "@/lib/admin/queries";
import { KIND_LABELS } from "@/lib/admin/view";
import { KIND_ADDED_BY_HAND } from "@/site/sections";
import { EntityFields } from "../../../EntityForm";
import { PendingButton } from "../../../PendingButton";
import { NoticeAlert } from "../../../NoticeAlert";

const KINDS = Object.keys(KIND_LABELS) as EntityKind[];

export default function NewEntityPage({ searchParams }: PageProps<"/admin/entities/new">) {
  return (
    <>
      <p className="admin__crumb">
        <Link href="/admin/entities">データ</Link> / 新しく登録する
      </p>
      <h1 className="admin__title">データを新しく登録する</h1>
      <Suspense fallback={<p className="admin__note">読み込んでいます</p>}>
        <NewEntity searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function NewEntity({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const params = await searchParams;
  const kind = KINDS.find((k) => k === params.kind) ?? null;
  if (!kind) {
    return (
      <form className="admin__form" method="get" action="/admin/entities/new">
        <FormField type="select" name="kind" label="種類" options={KINDS.map((k) => ({ value: k, label: KIND_LABELS[k] }))} defaultValue={KIND_ADDED_BY_HAND} />
        <div className="admin__buttons">
          <Button type="submit">次へ</Button>
        </div>
      </form>
    );
  }
  const options = await listOptions();
  return (
    <>
      <NoticeAlert />
      <p className="admin__note">
        公式サイトで確かめた事実だけを入れます。登録したデータは、確認待ちの画面で承認すると公開されます。
      </p>
      <form className="admin__form" action={createEntityForm}>
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="return_to" value={`/admin/entities/new?kind=${kind}`} />
        <EntityFields kind={kind} snapshot={{}} origins={{}} options={options} />
        <div className="admin__buttons">
          <PendingButton>登録する</PendingButton>
        </div>
      </form>
    </>
  );
}
