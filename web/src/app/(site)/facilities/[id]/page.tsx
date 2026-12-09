import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EntityHeader, SourceAttribution, amenityLabel } from "@/components";
import { placeAmenities, placePath, toSources } from "@/lib/search/mappers";
import { breadcrumbJsonLd, placeJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { detailMetadata, placeDescription, title } from "@/lib/seo/metadata";
import { getEntity } from "@/lib/search/repository";

export async function generateMetadata({ params }: PageProps<"/facilities/[id]">): Promise<Metadata> {
  const { id } = await params;
  const entity = await getEntity(id);
  if (!entity || entity.kind !== "facility" || !entity.place) {
    return { title: title("施設が見つかりません"), robots: { index: false } };
  }
  return detailMetadata(
    placePath("facility", entity.public_id),
    `${entity.name}（${entity.city?.name ?? "つくば周辺"}）`,
    placeDescription({
      name: entity.name,
      city: entity.city?.name ?? null,
      category: entity.category?.name ?? null,
      address: entity.place.address,
      hours: entity.place.hours_text,
    }),
    false,
  );
}

export default function FacilityPage({ params }: PageProps<"/facilities/[id]">) {
  return (
    <main className="app__main app__article">
      <Suspense fallback={<p className="app__empty">施設を読み込んでいます</p>}>
        <FacilityDetail params={params} />
      </Suspense>
    </main>
  );
}

async function FacilityDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const entity = await getEntity(id);
  if (!entity || entity.kind !== "facility" || !entity.place) notFound();
  const now = new Date().toISOString();
  const place = entity.place;
  const amenities = placeAmenities(place.amenities, place.is_free).map((a) => amenityLabel(a.key, a.value));
  const rows = [
    { term: "住所", value: place.address },
    { term: "地域", value: entity.areas.length ? entity.areas.map((a) => a.name).join("、") : null },
    { term: "利用時間", value: place.hours_text },
    { term: "休館日", value: place.closed_days_text },
    { term: "料金", value: place.fee_text ?? (place.is_free === true ? "無料" : null) },
    { term: "予約", value: place.reservation_text },
    { term: "利用条件", value: place.conditions_text },
    { term: "アクセス", value: place.access_text },
    { term: "設備", value: amenities.length ? amenities.join("、") : null },
  ];

  const breadcrumbs = [
    { label: "ホーム", href: "/" },
    { label: "公共施設", href: "/facilities" },
    ...(entity.city ? [{ label: entity.city.name, href: `/facilities?city=${entity.city.slug}` }] : []),
    { label: entity.name },
  ];
  const path = placePath("facility", entity.public_id);
  const structured = [
    breadcrumbJsonLd(breadcrumbs, path),
    placeJsonLd({
      name: entity.name,
      path,
      categorySlug: entity.category?.slug ?? null,
      address: place.address,
      city: entity.city?.name ?? null,
      latitude: place.latitude,
      longitude: place.longitude,
      officialUrl: place.official_url,
    }),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(structured) }} />
      <EntityHeader
        breadcrumbs={breadcrumbs}
        category={entity.category?.name}
        title={entity.name}
        municipality={entity.city?.name}
        summary={entity.summary}
        officialUrl={place.official_url}
      />
      {entity.status === "stale" && (
        <p className="app__notice">この情報は古くなっている可能性があります。公式サイトで最新の情報を確かめてください。</p>
      )}
      <section className="app__detail">
        <h2>施設の情報</h2>
        <dl className="app__facts">
          {rows.map((row) => (
            <div key={row.term}>
              <dt>{row.term}</dt>
              <dd>{row.value ?? "記載なし"}</dd>
            </div>
          ))}
        </dl>
      </section>
      <SourceAttribution sources={toSources(entity.sources)} checkedAt={entity.last_verified_at} now={now} />
    </>
  );
}
