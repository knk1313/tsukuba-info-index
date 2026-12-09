import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Alert, Button, FormField, ReviewComparison, StatusBadge } from "@/components";
import { approveReviewForm, rejectReviewForm } from "@/lib/admin/actions";
import type { EntityKind } from "@/lib/admin/changes";
import { getReview, listOptions } from "@/lib/admin/queries";
import { KIND_LABELS, REVIEW_REASON_LABELS, buildReviewItems } from "@/lib/admin/view";
import { NoticeAlert } from "../../../NoticeAlert";

export default function ReviewPage({ params, searchParams }: PageProps<"/admin/review/[id]">) {
  return (
    <Suspense fallback={<p className="admin__note">読み込んでいます</p>}>
      <Review params={params} searchParams={searchParams} />
    </Suspense>
  );
}

interface ExtractionRow {
  method: string;
  model: string | null;
  prompt_version: string | null;
  output: Record<string, unknown> | null;
  evidence: Record<string, string> | null;
  document: { url: string } | { url: string }[] | null;
}

function one<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
}

async function Review({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const { id } = await params;
  const [data, options] = await Promise.all([getReview(id), listOptions()]);
  if (!data) notFound();
  const { review, entity, snapshot } = data;
  const kind = entity.kind as EntityKind;
  const extraction = one(review.extraction as unknown as ExtractionRow | ExtractionRow[] | null);
  const document = extraction ? one(extraction.document) : null;
  const items = buildReviewItems({
    kind,
    labels: {
      city_slug: Object.fromEntries(options.cities.map((c) => [c.slug, c.name])),
      category_slug: Object.fromEntries(options.categories.filter((c) => c.kind === kind).map((c) => [c.slug, c.name])),
    },
    snapshot,
    origins: (entity.field_origins ?? {}) as Record<string, { by?: string }>,
    extraction: extraction
      ? {
          method: extraction.method,
          output: extraction.output ?? {},
          evidence: extraction.evidence ?? {},
          documentUrl: document?.url ?? null,
        }
      : null,
  });
  const self = `/admin/review/${review.id}`;
  const open = review.state === "open";
  return (
    <>
      <p className="admin__crumb">
        <Link href="/admin">確認待ち</Link> / {KIND_LABELS[kind]}
      </p>
      <h1 className="admin__title">{entity.name}</h1>
      <p>
        <StatusBadge label={REVIEW_REASON_LABELS[review.reason] ?? review.reason} tone="info" />{" "}
        {extraction?.method === "ai" && `AIで抽出（${extraction.model}、${extraction.prompt_version}）`}
      </p>
      <NoticeAlert params={await searchParams} />
      {!open && <Alert tone="info" title="この確認は済んでいます">{review.state === "approved" ? "承認済み" : "却下済み"}です。</Alert>}
      {review.reason === "duplicate" && (
        <Alert tone="warning" title="重複の疑いがあります" action={{ label: "重複の候補を見る", href: "/admin/duplicates" }}>
          重複かどうかは、重複の候補の画面で決めます。
        </Alert>
      )}
      <ReviewComparison items={items} />
      {open && (
        <>
          <p className="admin__note">
            値を直してから公開するときは、<Link href={`/admin/entities/${entity.public_id}?return_to=${encodeURIComponent(self)}`}>このデータを編集</Link>
            して保存し、この画面に戻って承認します。
          </p>
          <form className="admin__decision" action={approveReviewForm}>
            <input type="hidden" name="review_id" value={review.id} />
            <input type="hidden" name="entity_id" value={entity.id} />
            <input type="hidden" name="kind" value={kind} />
            <input type="hidden" name="return_to" value="/admin" />
            <FormField type="textarea" name="note" label="メモ" description="確かめた公式のページや、却下する理由を書いておきます。" rows={3} />
            <div className="admin__buttons">
              <Button type="submit">承認して公開する</Button>
              <Button type="submit" variant="secondary" formAction={rejectReviewForm}>
                却下する
              </Button>
            </div>
          </form>
        </>
      )}
    </>
  );
}
