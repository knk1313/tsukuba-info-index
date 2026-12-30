import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Breadcrumb, EventCard, Pagination, PlaceCard, SortSelect, hiddenFieldsFrom } from "@/components";
import { FACILITY_INDEX_LABEL, FACILITY_INDEX_PATH } from "@/lib/facilities";
import { featuredFirst, inRegion } from "@/lib/featured";
import { PARK_MAP_LABEL, parkMapHref } from "@/lib/parks/parks";
import {
  placeWords,
  regionKind,
  regionListLabel,
  regionPath,
  regionTopics,
  regionTotal,
  scopeFor,
  shownKinds,
  summarize,
  withRecords,
  type RegionKind,
} from "@/lib/regions";
import { toEventSummary, toPlaceSummary, type EventRow, type PlaceCardRow } from "@/lib/search/mappers";
import {
  EVENT_SORTS,
  PLACE_SORTS,
  pageHref,
  parseEventQuery,
  parsePlaceQuery,
  toSearchParams,
  type RawParams,
} from "@/lib/search/params";
import {
  eventPlaces,
  featuredPlaces,
  listRegions,
  regionCounts,
  searchEvents,
  searchPlaces,
  type Region,
} from "@/lib/search/repository";
import { SEASONS_PATH, regionSeasonLinks } from "@/lib/seasons";
import { INDEX_THRESHOLDS, meetsThreshold, regionListIndexable } from "@/lib/seo/config";
import { breadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { regionMetadata, title } from "@/lib/seo/metadata";
import { venuesOf, type Venue } from "@/lib/venues";
import { CityTiles } from "./CityTiles";
import { EventDateRow, EventDateRows } from "./EventDateRows";
import { VenueEvents } from "./VenueEvents";

const SECTION_SIZE = 6;
const MOST_AT_ONCE = 100;

async function findRegion(slug: string): Promise<Region | null> {
  return (await listRegions()).find((r) => r.slug === slug) ?? null;
}

function regionPrefix(region: Region): string {
  return region.region_type === "city" ? region.name : `${region.name}（つくば市）`;
}

export async function regionIndexMetadata(): Promise<Metadata> {
  return regionMetadata(
    "/areas",
    "地域から探す",
    "つくば市と周辺の市町村、研究学園やつくば駅周辺などのエリアごとに、イベント、公共施設、公園をまとめています。",
    true,
  );
}

export function RegionIndexPage() {
  return (
    <main className="app__main">
      <h1 className="app__page-title">地域から探す</h1>
      <Suspense fallback={<p className="app__empty">地域を読み込んでいます</p>}>
        <RegionIndex />
      </Suspense>
    </main>
  );
}

async function RegionIndex() {
  await connection();
  const regions = await withRecords(await listRegions(), regionCounts);
  const cities = regions.filter((r) => r.region_type === "city");
  const areas = regions.filter((r) => r.region_type === "area");
  const counts = await Promise.all(cities.map((city) => regionCounts(city.slug)));
  const hasFacilities = counts.flat().some(({ kind, count }) => kind === "facility" && Number(count) > 0);
  return (
    <>
      <section className="app__section">
        <div className="app__section-head">
          <h2>市町村</h2>
          {hasFacilities && <Link href={FACILITY_INDEX_PATH}>{FACILITY_INDEX_LABEL}</Link>}
        </div>
        <CityTiles cities={cities} withTotal />
      </section>
      <section className="app__section">
        <div className="app__section-head">
          <h2>エリア</h2>
        </div>
        <ul className="app__links">
          {areas.map((r) => (
            <li key={r.slug}>
              <Link href={regionPath(r.slug)}>{r.name}</Link>（{r.total}件）
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export async function regionSummaryMetadata(params: Promise<{ slug: string }>): Promise<Metadata> {
  const { slug } = await params;
  const region = await findRegion(slug);
  if (!region) return { title: title("地域が見つかりません"), robots: { index: false } };
  const summaries = summarize(await regionCounts(slug));
  const places = placeWords(summaries);
  const subject = [`${region.name}で開かれるイベント`, ...(places.length > 0 ? [`${region.name}の${places.join("、")}`] : [])].join("と、");
  return regionMetadata(
    regionPath(slug),
    `${regionPrefix(region)}の${regionTopics(summaries)}`,
    `${subject}を、出典と最終確認日時つきでまとめています。`,
    meetsThreshold(regionTotal(summaries), INDEX_THRESHOLDS.areaSummary),
  );
}

export function RegionSummaryPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <main className="app__main">
      <Suspense fallback={<p className="app__empty">地域を読み込んでいます</p>}>
        <RegionSummary params={params} />
      </Suspense>
    </main>
  );
}

function crumbs(region: Region, kind?: RegionKind, category?: { slug: string; name: string }) {
  return [
    { label: "ホーム", href: "/" },
    { label: "地域", href: "/areas" },
    { label: region.name, href: kind ? regionPath(region.slug) : undefined },
    ...(kind ? [{ label: kind.label, href: category ? regionPath(region.slug, kind.segment) : undefined }] : []),
    ...(category ? [{ label: category.name }] : []),
  ];
}

async function RegionSummary({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const region = await findRegion(slug);
  if (!region) notFound();
  const now = new Date();
  const scope = scopeFor(region);
  const summaries = summarize(await regionCounts(slug));
  const [featured, events, facilities, spots, workspaces] = await Promise.all([
    featuredPlaces(),
    searchEvents({ ...parseEventQuery({}), ...scope }, now, SECTION_SIZE),
    searchPlaces("facility", { ...parsePlaceQuery({}), ...scope }, SECTION_SIZE),
    searchPlaces("spot", { ...parsePlaceQuery({}), ...scope }, SECTION_SIZE),
    searchPlaces("workspace", { ...parsePlaceQuery({}), ...scope }, SECTION_SIZE),
  ]);
  const placesOf = (kind: "facility" | "spot", usual: PlaceCardRow[]) => featuredFirst(featured[kind].filter(inRegion(region)), usual, SECTION_SIZE);
  const items = crumbs(region);
  const seasons = regionSeasonLinks(slug);
  const sections = shownKinds([
    { summary: summaries[0], cards: events.items.map((row) => <EventDateRow key={row.public_id} row={row} now={now} />) },
    { summary: summaries[1], cards: placesOf("facility", facilities.items).map((row) => <PlaceCard key={row.public_id} place={toPlaceSummary(row, "facility")} layout="compact" />) },
    { summary: summaries[2], cards: placesOf("spot", spots.items).map((row) => <PlaceCard key={row.public_id} place={toPlaceSummary(row, "spot")} layout="compact" />) },
    { summary: summaries[3], cards: workspaces.items.map((row) => <PlaceCard key={row.public_id} place={toPlaceSummary(row, "workspace")} layout="compact" />) },
  ]);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd(items, regionPath(slug))) }} />
      <Breadcrumb items={items} />
      <h1 className="app__page-title">{regionPrefix(region)}の{regionTopics(summaries)}</h1>
      {region.description && <p className="app__notice">範囲：{region.description}</p>}
      {sections.map(({ summary, cards }) => (
        <section key={summary.kind.segment} className="app__section">
          <div className="app__section-head">
            <h2>
              {summary.kind.label}（{summary.total}件）
            </h2>
            {summary.total > 0 && <Link href={regionPath(slug, summary.kind.segment)}>すべて見る</Link>}
          </div>
          {cards.length === 0 ? (
            <p className="app__empty">
              まだ掲載していません。<Link href={`/${summary.kind.segment}`}>ほかの地域の{summary.kind.label}</Link>
            </p>
          ) : summary.kind.kind === "event" ? (
            <EventDateRows>{cards}</EventDateRows>
          ) : (
            <div className="app__event-grid">{cards}</div>
          )}
          {summary.categories.length > 0 && (
            <ul className="app__links">
              {summary.categories.map((c) => (
                <li key={c.slug}>
                  <Link href={regionPath(slug, summary.kind.segment, c.slug)}>
                    {c.name}（{c.count}件）
                  </Link>
                </li>
              ))}
              {region.region_type === "city" && summary.kind.kind === "spot" && summary.categories.some((c) => c.slug === "park") && (
                <li>
                  <Link href={parkMapHref(slug)}>
                    {region.name}の{PARK_MAP_LABEL}
                  </Link>
                </li>
              )}
            </ul>
          )}
        </section>
      ))}
      {seasons.length > 0 && (
        <section className="app__section">
          <div className="app__section-head">
            <h2>季節</h2>
          </div>
          <ul className="app__links">
            {seasons.map((link) => (
              <li key={link.href}>
                <Link href={link.href}>{link.label}</Link>
              </li>
            ))}
            <li>
              <Link href={SEASONS_PATH}>季節の催し</Link>
            </li>
          </ul>
        </section>
      )}
    </>
  );
}

interface ListParams {
  slug: string;
  kind: string;
  category?: string;
}

function listQueries(region: Region, category: string | undefined, { page, sort }: RawParams) {
  const scope = { ...scopeFor(region), categories: category ? [category] : [] };
  return { events: { ...parseEventQuery({ page, sort }), ...scope }, places: { ...parsePlaceQuery({ page, sort }), ...scope } };
}

async function shownPage(kind: RegionKind, { events, places }: ReturnType<typeof listQueries>): Promise<number> {
  if (places.page === 1) return 1;
  if (kind.kind !== "event") return (await searchPlaces(kind.kind, places)).page;
  await io();
  return (await searchEvents(events, new Date())).page;
}

export async function regionListMetadata(
  params: Promise<ListParams>,
  searchParams: Promise<RawParams>,
): Promise<Metadata> {
  const { slug, kind: segment, category } = await params;
  const region = await findRegion(slug);
  const kind = regionKind(segment);
  if (!region || !kind) return { title: title("ページが見つかりません"), robots: { index: false } };
  const counts = summarize(await regionCounts(slug)).find((s) => s.kind.segment === segment);
  const categoryInfo = category ? counts?.categories.find((c) => c.slug === category) : null;
  if (category && !categoryInfo) return { title: title("ページが見つかりません"), robots: { index: false } };
  const label = counts ? regionListLabel(counts, categoryInfo) : kind.label;
  const count = categoryInfo ? categoryInfo.count : (counts?.total ?? 0);
  const subject = kind.kind === "workspace" && !label.includes("勉強") ? `${region.name}で勉強や仕事に使える${label}` : `${region.name}の${label}`;
  return regionMetadata(
    regionPath(slug, segment, category),
    `${regionPrefix(region)}の${label}一覧`,
    `${subject}を${count}件まとめています。出典と最終確認日時つきで、公式サイトの情報を確かめられます。`,
    regionListIndexable({ regionType: region.region_type, kind: kind.kind, category, count }),
    await shownPage(kind, listQueries(region, category, await searchParams)),
  );
}

export function RegionListPage({ params, searchParams }: { params: Promise<ListParams>; searchParams: Promise<RawParams> }) {
  return (
    <main className="app__main">
      <Suspense fallback={<p className="app__empty">読み込んでいます</p>}>
        <RegionList params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function cityVenues(region: Region, now: Date): Promise<Venue[]> {
  const read = (page: number) => searchEvents({ ...parseEventQuery({}), ...scopeFor(region), page }, now, MOST_AT_ONCE);
  const [first, places] = await Promise.all([read(1), eventPlaces(region.slug)]);
  const later = await Promise.all(Array.from({ length: first.totalPages - 1 }, (_, index) => read(index + 2)));
  const events: EventRow[] = [first, ...later].flatMap((page) => page.items);
  return venuesOf(events, places, region.name, now);
}

async function RegionList({ params, searchParams }: { params: Promise<ListParams>; searchParams: Promise<RawParams> }) {
  await connection();
  const { slug, kind: segment, category } = await params;
  const raw = await searchParams;
  const region = await findRegion(slug);
  const kind = regionKind(segment);
  if (!region || !kind) notFound();
  const counts = summarize(await regionCounts(slug)).find((s) => s.kind.segment === segment);
  const categoryInfo = category ? counts?.categories.find((c) => c.slug === category) : undefined;
  if (category && !categoryInfo) notFound();
  const queries = listQueries(region, category, raw);
  const path = regionPath(slug, segment, category);
  const now = new Date();
  const search = toSearchParams(raw);
  const pageOnly = { page: raw.page, sort: raw.sort };
  const items = crumbs(region, kind, categoryInfo);
  let total = 0;
  let page = 1;
  let totalPages = 1;
  let cards: React.ReactNode[] = [];
  let venues: Venue[] = [];
  let sortOptions: readonly { value: string; label: string }[] = PLACE_SORTS;
  let sortValue: string = "name";
  if (kind.kind === "event") {
    const result = await searchEvents(queries.events, now);
    ({ total, page, totalPages } = result);
    cards = result.items.map((row) => <EventCard key={row.public_id} event={toEventSummary(row)} now={now.toISOString()} headingLevel={2} />);
    if (region.region_type === "city" && !category && page === 1) venues = await cityVenues(region, now);
    sortOptions = EVENT_SORTS;
    sortValue = queries.events.sort;
  } else {
    const result = await searchPlaces(kind.kind, queries.places);
    ({ total, page, totalPages } = result);
    cards = result.items.map((row) => <PlaceCard key={row.public_id} place={toPlaceSummary(row, kind.kind)} headingLevel={2} />);
    sortValue = queries.places.sort;
  }
  const label = counts ? regionListLabel(counts, categoryInfo) : kind.label;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd(items, path)) }} />
      <Breadcrumb items={items} />
      <h1 className="app__page-title">
        {regionPrefix(region)}の{label}
      </h1>
      <VenueEvents venues={venues} now={now} />
      <div className="app__events-main">
        <div className="app__events-bar">
          <span>{total}件</span>
          <SortSelect options={sortOptions} value={sortValue} action={path} hiddenFields={hiddenFieldsFrom(search, ["sort", "page"])} />
        </div>
        {cards.length === 0 ? (
          <p className="app__empty">
            まだ掲載していません。<Link href={regionPath(slug)}>{region.name}のほかの情報</Link>
          </p>
        ) : (
          <div className="app__event-grid">{cards}</div>
        )}
        <Pagination page={page} totalPages={totalPages} hrefFor={(p) => pageHref(path, pageOnly, p)} />
      </div>
    </>
  );
}

