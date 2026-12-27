import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  EntityHeader,
  EventCard,
  FilterPanel,
  Pagination,
  PlaceCard,
  SortSelect,
  SourceAttribution,
  amenityLabel,
  hiddenFieldsFrom,
} from "@/components";
import { NearbyParks } from "./NearbyParks";
import { placeFilterGroups, unknownAmenityNote } from "./filters";
import { PLACE_KINDS, type PlaceKindConfig } from "@/lib/places";
import { withRecords } from "@/lib/regions";
import { placeAmenities, placePath, toEventSummary, toPlaceSummary, toSources } from "@/lib/search/mappers";
import { PLACE_SORTS, pageHref, parseEventQuery, parsePlaceQuery, toSearchParams, type RawParams } from "@/lib/search/params";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG, staticIds } from "@/lib/search/cache";
import { getEntity, listCategories, listCities, listIndexableEntities, nearbyPlaces, regionCounts, searchEvents, searchPlaces } from "@/lib/search/repository";
import { presentFacts } from "@/lib/facts";
import { breadcrumbJsonLd, placeJsonLd, serializeJsonLd, webPageJsonLd } from "@/lib/seo/jsonld";
import { detailMetadata, listLanding, listMetadata, placeDescription, title, type ListLanding } from "@/lib/seo/metadata";

const FILTER_NAMES = ["city", "category", "amenity", "fee"];

async function placeLanding(config: PlaceKindConfig, params: RawParams): Promise<ListLanding | null> {
  return listLanding(params, { subject: null, categories: await listCategories(config.kind), weekend: null });
}

export async function placeListMetadata(config: PlaceKindConfig, searchParams: Promise<RawParams>): Promise<Metadata> {
  const params = await searchParams;
  const landing = await placeLanding(config, params);
  const count = landing ? (await searchPlaces(config.kind, parsePlaceQuery(params))).total : 0;
  return listMetadata(config.path, params, config.listHeading, config.listDescription, { landing, count });
}

async function PlaceListHeading({ config, searchParams }: { config: PlaceKindConfig; searchParams: Promise<RawParams> }) {
  const landing = await placeLanding(config, await searchParams);
  return <h1 className="app__page-title">{landing?.heading ?? `${config.label}を探す`}</h1>;
}

export function PlaceListPage({ config, searchParams }: { config: PlaceKindConfig; searchParams: Promise<RawParams> }) {
  return (
    <main className="app__main">
      <Suspense fallback={<h1 className="app__page-title">{config.label}を探す</h1>}>
        <PlaceListHeading config={config} searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<p className="app__empty">{config.label}を読み込んでいます</p>}>
        <PlaceResults config={config} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function PlaceResults({ config, searchParams }: { config: PlaceKindConfig; searchParams: Promise<RawParams> }) {
  await connection();
  const params = await searchParams;
  const query = parsePlaceQuery(params);
  const [result, cities, categories] = await Promise.all([
    searchPlaces(config.kind, query),
    listCities().then((all) => withRecords(all, regionCounts, query.cities)),
    listCategories(config.kind),
  ]);
  const search = toSearchParams(params);
  const amenityNote = unknownAmenityNote(config, query.amenities);
  return (
    <div className="app__events">
      <FilterPanel
        breakpoint={960}
        groups={placeFilterGroups(cities, categories, config)}
        values={params}
        action={config.path}
        clearHref={config.path}
        hiddenFields={hiddenFieldsFrom(search, [...FILTER_NAMES, "page"])}
      />
      <div className="app__events-main">
        <div className="app__events-bar">
          <span>
            {query.q ? `「${query.q}」で ` : ""}
            {result.total}件
          </span>
          <SortSelect
            options={PLACE_SORTS}
            value={query.sort}
            action={config.path}
            hiddenFields={hiddenFieldsFrom(search, ["sort", "page"])}
          />
        </div>
        {amenityNote && <p className="app__notice">{amenityNote}</p>}
        {result.items.length === 0 ? (
          <p className="app__empty">
            条件に合う{config.label}はありません。<Link href={config.path}>条件をクリア</Link>して探し直せます。
          </p>
        ) : (
          <div className="app__event-grid">
            {result.items.map((row) => (
              <PlaceCard
                key={row.public_id}
                place={toPlaceSummary(row, config.kind)}
                headingLevel={2}
              />
            ))}
          </div>
        )}
        <Pagination
          page={result.page}
          totalPages={result.totalPages}
          hrefFor={(page) => pageHref(config.path, params, page)}
        />
      </div>
    </div>
  );
}

export async function placeDetailMetadata(config: PlaceKindConfig, params: Promise<{ id: string }>): Promise<Metadata> {
  const { id } = await params;
  return cachedPlaceMetadata(config.kind, id);
}

export async function placeStaticParams(kind: string): Promise<{ id: string }[]> {
  return staticIds(await listIndexableEntities(), kind);
}

async function cachedPlaceMetadata(kind: PlaceKindConfig["kind"], id: string): Promise<Metadata> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  const config = PLACE_KINDS[kind];
  const entity = await getEntity(id);
  if (!entity || entity.kind !== config.kind || !entity.place) {
    return { title: title(`${config.label}が見つかりません`), robots: { index: false } };
  }
  return detailMetadata(
    placePath(config.kind, entity.public_id),
    `${entity.name}（${entity.city?.name ?? "つくば周辺"}）`,
    placeDescription({
      name: entity.name,
      city: entity.city?.name ?? null,
      category: entity.category?.name ?? null,
      address: entity.place.address,
      hours: entity.place.hours_text,
      parking: entity.place.amenities?.parking,
      play: entity.place.amenities,
      access: entity.place.access_text,
    }),
    false,
  );
}

export function PlaceDetailPage({ config, params }: { config: PlaceKindConfig; params: Promise<{ id: string }> }) {
  return (
    <main className="app__main app__article">
      <Suspense fallback={<p className="app__empty">{config.label}を読み込んでいます</p>}>
        <PlaceDetail config={config} params={params} />
      </Suspense>
    </main>
  );
}

async function PlaceDetail({ config, params }: { config: PlaceKindConfig; params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CachedPlaceDetail kind={config.kind} id={id} />;
}

async function CachedPlaceDetail({ kind, id }: { kind: PlaceKindConfig["kind"]; id: string }) {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  const config = PLACE_KINDS[kind];
  const entity = await getEntity(id);
  if (!entity || entity.kind !== config.kind || !entity.place) notFound();
  const now = new Date().toISOString();
  const place = entity.place;
  const [events, parks, nearby] = await Promise.all([
    searchEvents({ ...parseEventQuery({}), place: entity.public_id }, new Date(now), 6),
    nearbyPlaces(entity.public_id, "park"),
    entity.city
      ? searchPlaces(
          config.kind,
          { ...parsePlaceQuery({}), cities: [entity.city.slug], categories: entity.category ? [entity.category.slug] : [] },
          7,
        )
      : Promise.resolve(null),
  ]);
  const related = (nearby?.items ?? []).filter((row) => row.public_id !== entity.public_id).slice(0, 6);
  const regionList = entity.city
    ? `/areas/${entity.city.slug}${config.path}${entity.category ? `/${entity.category.slug}` : ""}`
    : null;
  const amenities = placeAmenities(place.amenities, place.is_free).map((a) => amenityLabel(a.key, a.value));
  const rows = presentFacts([
    { term: "住所", value: place.address },
    { term: "地域", value: entity.areas.length ? entity.areas.map((a) => a.name).join("、") : null },
    { term: "利用時間", value: place.hours_text },
    { term: "休み", value: place.closed_days_text },
    { term: "料金", value: place.fee_text ?? (place.is_free === true ? "無料" : null) },
    { term: "予約", value: place.reservation_text },
    { term: "利用条件", value: place.conditions_text },
    { term: "アクセス", value: place.access_text },
    { term: "設備", value: amenities.length ? amenities.join("、") : null },
  ]);
  const breadcrumbs = [
    { label: "ホーム", href: "/" },
    { label: config.label, href: config.path },
    ...(entity.city ? [{ label: entity.city.name, href: `/areas/${entity.city.slug}${config.path}` }] : []),
    { label: entity.name },
  ];
  const path = placePath(config.kind, entity.public_id);
  const description = placeDescription({
    name: entity.name,
    city: entity.city?.name ?? null,
    category: entity.category?.name ?? null,
    address: place.address,
    hours: place.hours_text,
    parking: place.amenities?.parking,
    play: place.amenities,
    access: place.access_text,
  });
  const structured = [
    breadcrumbJsonLd(breadcrumbs, path),
    webPageJsonLd({
      path,
      name: `${entity.name}（${entity.city?.name ?? "つくば周辺"}）`,
      description,
      lastVerifiedAt: entity.last_verified_at,
      sources: toSources(entity.sources),
    }),
    placeJsonLd({
      name: entity.name,
      path,
      categorySlug: entity.category?.slug ?? null,
      address: place.address,
      city: entity.city?.name ?? null,
      latitude: place.latitude,
      longitude: place.longitude,
      officialUrl: place.official_url,
      description,
      isFree: place.is_free,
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
        <p className="app__notice">情報が古い可能性があります。公式サイトで確かめてください。</p>
      )}
      {rows.length > 0 && (
        <section className="app__detail">
          <h2>{config.label}の情報</h2>
          <dl className="app__facts">
            {rows.map((row) => (
              <div key={row.term}>
                <dt>{row.term}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {events.items.length > 0 && (
        <section className="app__detail">
          <h2>ここで開かれるイベント</h2>
          <div className="app__event-grid">
            {events.items.map((row) => (
              <EventCard key={row.public_id} event={toEventSummary(row)} now={now} layout="compact" headingLevel={3} />
            ))}
          </div>
        </section>
      )}
      <NearbyParks parks={parks} heading="近くの公園" />
      {related.length > 0 && entity.city && (
        <section className="app__detail">
          <div className="app__section-head">
            <h2>
              {entity.city.name}の{entity.category?.name ?? config.label}
            </h2>
            {regionList && <Link href={regionList}>すべて見る</Link>}
          </div>
          <div className="app__event-grid">
            {related.map((row) => (
              <PlaceCard key={row.public_id} place={toPlaceSummary(row, config.kind)} layout="compact" headingLevel={3} />
            ))}
          </div>
        </section>
      )}
      <SourceAttribution sources={toSources(entity.sources)} checkedAt={entity.last_verified_at} now={now} />
    </>
  );
}
