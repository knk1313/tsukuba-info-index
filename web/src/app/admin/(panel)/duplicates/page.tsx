import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DataTable, type DataTableColumn } from "@/components";
import { decideDuplicateForm } from "@/lib/admin/actions";
import type { EntityKind } from "@/lib/admin/changes";
import { listDuplicates } from "@/lib/admin/queries";
import { KIND_LABELS } from "@/lib/admin/view";
import { PendingButton } from "../../PendingButton";
import { NoticeAlert } from "../../NoticeAlert";

type Row = Awaited<ReturnType<typeof listDuplicates>>[number];
type Side = { id: string; public_id: string; name: string; kind: string };

function side(value: unknown): Side {
  return (Array.isArray(value) ? value[0] : value) as Side;
}

export default function DuplicatesPage({ searchParams }: PageProps<"/admin/duplicates">) {
  return (
    <>
      <h1 className="admin__title">重複の候補</h1>
      <p className="admin__note">名前と場所、または名前と日付が近いデータの組です。同じものなら残す方を選ぶと、もう一方は非公開になります。</p>
      <Suspense fallback={<p className="admin__note">読み込んでいます</p>}>
        <Duplicates searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Duplicates({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const params = await searchParams;
  const rows = await listDuplicates();
  const columns: DataTableColumn<Row>[] = [
    { key: "a", header: "データA", cell: (r) => <Link href={`/admin/entities/${side(r.a).public_id}`}>{side(r.a).name}</Link> },
    { key: "b", header: "データB", cell: (r) => <Link href={`/admin/entities/${side(r.b).public_id}`}>{side(r.b).name}</Link> },
    { key: "kind", header: "種類", cell: (r) => KIND_LABELS[side(r.a).kind as EntityKind] },
    { key: "score", header: "似ている度合い", cell: (r) => Number(r.score).toFixed(2), align: "end" },
    {
      key: "decide",
      header: "判定",
      cell: (r) => (
        <form action={decideDuplicateForm} className="admin__buttons">
          <input type="hidden" name="candidate_id" value={r.id} />
          <PendingButton size="sm" name="keep" value={side(r.a).id} formAction={decideSame}>
            Aを残す
          </PendingButton>
          <PendingButton size="sm" name="keep" value={side(r.b).id} formAction={decideSame}>
            Bを残す
          </PendingButton>
          <PendingButton size="sm" variant="secondary" name="decision" value="different">
            別のもの
          </PendingButton>
        </form>
      ),
    },
  ];
  return (
    <>
      <NoticeAlert params={params} />
      <DataTable caption="重複の候補" columns={columns} rows={rows} rowKey={(r) => r.id} empty="判定待ちの重複の候補はありません。" />
    </>
  );
}

async function decideSame(form: FormData) {
  "use server";
  form.set("decision", "same");
  await decideDuplicateForm(form);
}
