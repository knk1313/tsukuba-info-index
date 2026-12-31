import { PageTitle } from "@/area/PageText";
import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  AmenityTiles,
  EntityHeader,
  EventCard,
  FilterPanel,
  Pagination,
  PlaceCard,
  SortSelect,
  SourceAttribution,
  hiddenFieldsFrom,
} from "@/components";
import { CompoundPlaces } from "./CompoundPlaces";
import { MapLink } from "./MapLink";
import { Around } from "./NearbyParks";
import { ParkMapLink } from "./ParkMapLink";
import { NextStep, placeNextStep } from "./NextStep";
import { placeFilterGroups, unknownAmenityNote } from "./filters";
import { LaterCategoryLinks, categoriesWithRecords } from "./CategoryLinks";
import { compoundOf, parkNameOf, type Compound } from "@/lib/parks/compound";
import { nearbyPins, type PlacePosition } from "@/lib/parks/nearby";
import type { Park } from "@/lib/parks/parks";
import { PLACE_KINDS, type PlaceKindConfig } from "@/lib/places";
import { withRecords } from "@/lib/regions";
import { AreaLinks } from "./AreaLinks";
import { orderedAmenities, placePath, toEventSummary, toPlaceSummary, toSources, type PlaceRow } from "@/lib/search/mappers";
import { PLACE_SORTS, pageHref, parseEventQuery, parsePlaceQuery, toSearchParams, type RawParams } from "@/lib/search/params";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG, staticIds } from "@/lib/search/cache";
import { getEntity, listCategories, listCities, listIndexableEntities, listParks, nearbyPlaces, placePosition, regionCounts, searchEvents, searchPlaces, type EntityDetail } from "@/lib/search/repository";
import { breadcrumbJsonLd, placeJsonLd, serializeJsonLd, webPageJsonLd } from "@/lib/seo/jsonld";
import { applicationDesk, feeValue, listedFacilities, placeFacts, splitHours, type ApplicationDesk } from "@/lib/place-facts";
import { cardBands, openWeek } from "@/lib/open-hours";
import { HoursBands } from "@/area/OpenWeek";
import { OpenWeek } from "./OpenWeek";
import { sourcesFirst } from "./detail-order";
import { RELATED_CANDIDATES, relatedRows } from "./related";
import { detailMetadata, listLanding, listMetadata, namesPageNumber, placeDescription, placeHeading, title, type ListLanding, type PlaceFacts } from "@/lib/seo/metadata";
import { CardGrid } from "@/area/CardGrid";
import { EmptyState } from "@/area/EmptyState";
import { FactTable } from "@/area/FactTable";
import { Notice } from "@/area/Notice";
import { ResultsBar, ResultsLayout } from "@/area/ResultsLayout";
import { DetailSection } from "@/area/Sections";

const FILTER_NAMES = ["city", "category", "amenity", "fee"];

async function placeLanding(config: PlaceKindConfig, params: RawParams): Promise<ListLanding | null> {
  return listLanding(params, { subject: null, categories: await listCategories(config.kind), weekend: null });
}

export async function placeListMetadata(config: PlaceKindConfig, searchParams: Promise<RawParams>): Promise<Metadata> {
  const params = await searchParams;
  const landing = await placeLanding(config, params);
  const shown = landing || namesPageNumber(params, landing) ? await searchPlaces(config.kind, parsePlaceQuery(params)) : null;
  return listMetadata(config.path, params, config.listHeading, config.listDescription, { landing, count: shown?.total ?? 0, shownPage: shown?.page });
}

function PlaceListTop({ config, heading, cities }: { config: PlaceKindConfig; heading: string; cities: readonly string[] }) {
  return (
    <>
      <PageTitle>{heading}</PageTitle>
      {config.kind === "spot" && <ParkMapLink cities={cities} />}
    </>
  );
}

async function PlaceListHeading({ config, searchParams }: { config: PlaceKindConfig; searchParams: Promise<RawParams> }) {
  const params = await searchParams;
  const landing = await placeLanding(config, params);
  return <PlaceListTop config={config} heading={landing?.heading ?? `${config.label}を探す`} cities={parsePlaceQuery(params).cities} />;
}

export function PlaceListPage({ config, searchParams }: { config: PlaceKindConfig; searchParams: Promise<RawParams> }) {
  return (
    <main className="app__main">
      <Suspense fallback={<PlaceListTop config={config} heading={`${config.label}を探す`} cities={[]} />}>
        <PlaceListHeading config={config} searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<EmptyState>{config.label}を読み込んでいます</EmptyState>}>
        <PlaceResults config={config} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function hoursChart(row: PlaceRow) {
  const bands = cardBands(row.hours_text, row.usual_hours_text);
  return bands && <HoursBands bands={bands} />;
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
    <ResultsLayout
      filter={
        <FilterPanel
          breakpoint={960}
          groups={placeFilterGroups(cities, categories, config)}
          values={params}
          action={config.path}
          clearHref={config.path}
          hiddenFields={hiddenFieldsFrom(search, [...FILTER_NAMES, "page"])}
        />
      }
    >
      <ResultsBar
        summary={
          <>
            {query.q ? `「${query.q}」で ` : ""}
            {result.total}件
          </>
        }
        sort={
          <SortSelect
            options={PLACE_SORTS}
            value={query.sort}
            action={config.path}
            hiddenFields={hiddenFieldsFrom(search, ["sort", "page"])}
          />
        }
      />
      {amenityNote && <Notice>{amenityNote}</Notice>}
      {result.items.length === 0 ? (
        <EmptyState>
          条件に合う{config.label}はありません。<Link href={config.path}>条件をクリア</Link>
        </EmptyState>
      ) : (
        <CardGrid>
          {result.items.map((row) => (
            <PlaceCard
              key={row.public_id}
              place={toPlaceSummary(row, config.kind)}
              headingLevel={2}
              hoursChart={config.kind === "workspace" && hoursChart(row)}
            />
          ))}
        </CardGrid>
      )}
      <Pagination
        page={result.page}
        totalPages={result.totalPages}
        hrefFor={(page) => pageHref(config.path, params, page)}
      />
      <LaterCategoryLinks
        path={config.path}
        label={config.label}
        current={query.categories}
        load={() => categoriesWithRecords(Promise.resolve(categories), async (c) => (await searchPlaces(config.kind, parsePlaceQuery({ category: c.slug }), 1)).total > 0)}
      />
    </ResultsLayout>
  );
}

export async function placeDetailMetadata(config: PlaceKindConfig, params: Promise<{ id: string }>): Promise<Metadata> {
  const { id } = await params;
  return cachedPlaceMetadata(config.kind, id);
}

export async function placeStaticParams(kind: string): Promise<{ id: string }[]> {
  return staticIds(await listIndexableEntities(), kind);
}

function describedFacts(entity: EntityDetail, place: NonNullable<EntityDetail["place"]>): PlaceFacts {
  const { hours, closed } = splitHours(place.hours_text, place.closed_days_text);
  return {
    name: entity.name,
    city: entity.city?.name ?? null,
    category: entity.category?.name ?? null,
    categorySlug: entity.category?.slug ?? null,
    address: place.address,
    hours,
    closed,
    fee: place.fee_text || place.is_free ? feeValue(place.fee_text, place.is_free) : null,
    reservation: place.reservation_text,
    parking: place.amenities?.parking,
    play: place.amenities,
    access: place.access_text,
    facilities: entity.category?.slug === "park" ? listedFacilities(entity.summary) : null,
  };
}

async function applicationDeskLink(entity: EntityDetail): Promise<(ApplicationDesk & { href: string }) | null> {
  const desk = applicationDesk(entity.place?.reservation_text ?? null);
  if (!desk || !entity.city) return null;
  const { name } = desk;
  const query = { ...parsePlaceQuery({ q: name }), cities: [entity.city.slug] };
  const found = await Promise.all(
    (["facility", "spot"] as const).map(async (kind) =>
      (await searchPlaces(kind, query)).items
        .filter((row) => row.name === name && row.public_id !== entity.public_id)
        .map((row) => placePath(kind, row.public_id)),
    ),
  );
  const [href] = found.flat();
  return href ? { ...desk, href } : null;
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
  const facts = describedFacts(entity, entity.place);
  return detailMetadata(placePath(config.kind, entity.public_id), placeHeading(facts), placeDescription(facts), false);
}

export function PlaceDetailPage({ config, params }: { config: PlaceKindConfig; params: Promise<{ id: string }> }) {
  return (
    <main className="app__main app__article">
      <Suspense fallback={<EmptyState>{config.label}を読み込んでいます</EmptyState>}>
        <PlaceDetail config={config} params={params} />
      </Suspense>
    </main>
  );
}

async function PlaceDetail({ config, params }: { config: PlaceKindConfig; params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CachedPlaceDetail kind={config.kind} id={id} />;
}

async function knownPosition(id: string, { latitude, longitude }: NonNullable<EntityDetail["place"]>): Promise<PlacePosition | null> {
  if (latitude === null || longitude === null) return placePosition(id);
  return { point: { lat: latitude, lng: longitude }, approximate: false };
}

async function loadCompound(entity: EntityDetail): Promise<Compound<PlaceRow, Park> | null> {
  if (!entity.city || !parkNameOf(entity.name)) return null;
  const [sports, parks] = await Promise.all([
    searchPlaces("facility", { ...parsePlaceQuery({}), cities: [entity.city.slug], categories: ["sports"] }, RELATED_CANDIDATES),
    listParks(),
  ]);
  return compoundOf({ id: entity.public_id, name: entity.name, city: entity.city.slug }, sports.items, parks);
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
  const [events, parks, position, nearby, compound] = await Promise.all([
    searchEvents({ ...parseEventQuery({}), place: entity.public_id }, new Date(now), 6),
    nearbyPlaces(entity.public_id, "park"),
    knownPosition(entity.public_id, place),
    entity.city
      ? searchPlaces(
          config.kind,
          { ...parsePlaceQuery({}), cities: [entity.city.slug], categories: entity.category ? [entity.category.slug] : [] },
          RELATED_CANDIDATES,
        )
      : Promise.resolve(null),
    loadCompound(entity),
  ]);
  const inCompound = new Set([...(compound?.parks ?? []).map((park) => park.id), ...(compound?.facilities ?? []).map((row) => row.public_id)]);
  const pins = position && parks.length > 0 ? nearbyPins(parks, await listParks()) : [];
  const related = relatedRows((nearby?.items ?? []).filter((row) => !inCompound.has(row.public_id)), entity.public_id);
  const regionList = entity.city
    ? `/areas/${entity.city.slug}${config.path}${entity.category ? `/${entity.category.slug}` : ""}`
    : null;
  const { summary, rows } = placeFacts({
    summary: entity.summary,
    address: place.address,
    areas: entity.areas.map((a) => a.name),
    hours: place.hours_text,
    closedDays: place.closed_days_text,
    fee: place.fee_text,
    isFree: place.is_free,
    reservation: place.reservation_text,
    conditions: place.conditions_text,
    access: place.access_text,
  });
  const week = kind === "spot" ? null : openWeek(place.hours_text, place.closed_days_text);
  const desk = await applicationDeskLink(entity);
  const leadWithSources = sourcesFirst(place.official_url);
  const sources = <SourceAttribution sources={toSources(entity.sources)} checkedAt={entity.last_verified_at} now={now} />;
  const breadcrumbs = [
    { label: "ホーム", href: "/" },
    { label: config.label, href: config.path },
    ...(entity.city ? [{ label: entity.city.name, href: `/areas/${entity.city.slug}${config.path}` }] : []),
    { label: entity.name },
  ];
  const path = placePath(config.kind, entity.public_id);
  const description = placeDescription(describedFacts(entity, place));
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
        summary={summary}
        officialUrl={place.official_url}
      />
      {entity.status === "stale" && (
        <Notice>情報が古い可能性があります。公式サイトで確かめてください。</Notice>
      )}
      <AmenityTiles amenities={orderedAmenities(config.kind, place.amenities, place.is_free)} />
      {rows.length > 0 && (
        <DetailSection heading={<>{config.label}の情報</>}>
          <FactTable
            facts={rows.map((row) => ({
              term: row.term,
              value: (
                <>
                  {row.term === "地域" ? (
                    <AreaLinks areas={entity.areas} segment={config.path.slice(1)} />
                  ) : row.term === "予約" && desk ? (
                    <>
                      申込先：<Link href={desk.href}>{desk.name}</Link>
                      {desk.rest}
                    </>
                  ) : (
                    row.value
                  )}
                  {row.term === "利用時間" && week && <OpenWeek week={week} now={new Date(now)} closedDays={place.closed_days_text} />}
                  {row.term === "住所" && <MapLink name={entity.name} address={place.address} city={entity.city?.name ?? null} />}
                </>
              ),
            }))}
          />
          <NextStep step={placeNextStep(place.official_url, rows.map((row) => row.term))} />
        </DetailSection>
      )}
      {leadWithSources && sources}
      {events.items.length > 0 && (
        <DetailSection heading="ここで開かれるイベント">
          <CardGrid>
            {events.items.map((row) => (
              <EventCard key={row.public_id} event={toEventSummary(row)} now={now} layout="compact" headingLevel={3} />
            ))}
          </CardGrid>
        </DetailSection>
      )}
      <CompoundPlaces compound={compound} listed={parks} />
      <Around id={entity.public_id} name={entity.name} position={position} parks={parks} pins={pins} />
      {related.length > 0 && entity.city && (
        <DetailSection
          heading={
            <>
              {entity.city.name}の{entity.category?.name ?? config.label}
            </>
          }
          links={regionList ? [{ label: "すべて見る", href: regionList }] : []}
        >
          <CardGrid>
            {related.map((row) => (
              <PlaceCard key={row.public_id} place={toPlaceSummary(row, config.kind)} layout="compact" headingLevel={3} />
            ))}
          </CardGrid>
        </DetailSection>
      )}
      {!leadWithSources && sources}
    </>
  );
}
