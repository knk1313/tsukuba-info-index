import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { DataTable, FormField, RevisionTimeline, StatusBadge, type DataTableColumn } from "@/components";
import { formatDateTime } from "@/components/format";
import { setStatusForm, updateEntityForm } from "@/lib/admin/actions";
import type { EntityKind } from "@/lib/admin/changes";
import { getAdminEntity, listOptions } from "@/lib/admin/queries";
import { AdminExternalLink } from "../../../AdminExternalLink";
import { KIND_LABELS, STATUS_LABELS, linkLabel, toRevision, type RevisionRow } from "@/lib/admin/view";
import { eventPath, placePath } from "@/lib/search/mappers";
import { EntityFields } from "../../../EntityForm";
import { PendingButton } from "../../../PendingButton";
import { NoticeAlert } from "../../../NoticeAlert";
import { ADMIN_BREAKPOINT } from "../../../breakpoint";

type Params = Record<string, string | string[] | undefined>;

export default function EntityPage({ params, searchParams }: PageProps<"/admin/entities/[id]">) {
  return (
    <Suspense fallback={<p className="admin__note">読み込んでいます</p>}>
      <Entity params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Entity({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Params> }) {
  await connection();
  const { id } = await params;
  const query = await searchParams;
  const [data, options] = await Promise.all([getAdminEntity(id), listOptions()]);
  if (!data) notFound();
  const { entity, snapshot, revisions, sources } = data;
  const kind = entity.kind as EntityKind;
  const self = `/admin/entities/${entity.public_id}`;
  const returnTo = typeof query.return_to === "string" && query.return_to.startsWith("/admin") ? query.return_to : self;
  const publicPath = kind === "event" ? eventPath(entity.public_id) : placePath(kind, entity.public_id);
  type SourceRow = (typeof sources)[number];
  const sourceColumns: DataTableColumn<SourceRow>[] = [
    {
      key: "name",
      header: "情報源",
      cell: (s) => <span className="admin__nowrap">{(s.source as unknown as { name: string } | null)?.name ?? ""}</span>,
    },
    {
      key: "url",
      header: "元のページ",
      cell: (s) => {
        const source = s.source as unknown as { name: string; attribution: string | null } | null;
        const label = source?.attribution || source?.name || s.source_url;
        return (
          <AdminExternalLink href={s.source_url} title={label}>
            {linkLabel(label)}
          </AdminExternalLink>
        );
      },
    },
    { key: "seen", header: "最終取得", cell: (s) => formatDateTime(s.last_seen_at), align: "end" },
    { key: "missing", header: "未検出", cell: (s) => String(s.missed_count), align: "end" },
  ];
  return (
    <>
      <p className="admin__crumb">
        <Link href="/admin/entities">データ</Link> / {KIND_LABELS[kind]}
      </p>
      <h1 className="admin__title">{entity.name}</h1>
      <p>
        <StatusBadge label={STATUS_LABELS[entity.status] ?? entity.status} tone={entity.status === "published" ? "success" : "info"} />{" "}
        最終確認：{entity.last_verified_at ? formatDateTime(entity.last_verified_at) : "未確認"}　
        {(entity.status === "published" || entity.status === "stale") && <Link href={publicPath}>公開ページを見る</Link>}
      </p>
      <NoticeAlert />
      <form className="admin__form" action={updateEntityForm}>
        <input type="hidden" name="entity_id" value={entity.id} />
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="return_to" value={returnTo} />
        <EntityFields
          kind={kind}
          snapshot={snapshot}
          origins={(entity.field_origins ?? {}) as Record<string, { by?: string }>}
          options={options}
        />
        <div className="admin__buttons">
          <PendingButton>保存する</PendingButton>
          <Link className="admin__cancel" href={returnTo}>
            戻る
          </Link>
        </div>
      </form>
      <form className="admin__decision" action={setStatusForm}>
        <input type="hidden" name="entity_id" value={entity.id} />
        <input type="hidden" name="return_to" value={self} />
        <FormField type="textarea" name="note" label="公開状態を変える理由" rows={2} />
        <div className="admin__buttons">
          {entity.status !== "published" && (
            <PendingButton name="status" value="published">
              公開する
            </PendingButton>
          )}
          {entity.status !== "archived" && (
            <PendingButton variant="danger" name="status" value="archived">
              公開を終える
            </PendingButton>
          )}
          {entity.status !== "pending_review" && (
            <PendingButton variant="secondary" name="status" value="pending_review">
              確認待ちに戻す
            </PendingButton>
          )}
        </div>
      </form>
      <section className="admin__section">
        <h2>情報源</h2>
        <DataTable breakpoint={ADMIN_BREAKPOINT} caption="このデータの情報源" columns={sourceColumns} rows={sources} rowKey={(s) => s.source_url} empty="情報源はありません。" />
      </section>
      <RevisionTimeline revisions={(revisions as RevisionRow[]).map((r) => toRevision(r))} />
    </>
  );
}
