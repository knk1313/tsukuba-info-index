import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { calendarRange, type CalendarEvent } from "../calendar";
import type { FacilityRow } from "../facilities";
import { FEATURED_PLACES, toFeaturedPlaces, type FeaturedPlaces, type FeaturedRow } from "../featured";
import { placePositionFrom, type PlacePosition, type PlacePositionRow } from "../parks/nearby";
import { toParks, type Park, type ParkRow } from "../parks/parks";
import { publicClient } from "../supabase";
import type { EventPlace } from "../venues";
import { withClosures, type ClosedDaysRow } from "./closures";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG, eventSearchArgs, type EventSearchArgs } from "./cache";
import { tokyoToday, type DateRange } from "./dates";
import { loadPage, type Page } from "./paging";
import { PAGE_SIZE, type EventQuery, type PlaceQuery } from "./params";
import { isListed, isSplit, withWholeRun, type EntitySourceRow, type EventRow, type ListedEntity, type NearbyPlaceRow, type OccurrenceTimes, type PlaceRow } from "./mappers";

function fail(what: string, error: { message: string }): never {
  throw new Error(`${what}: ${error.message}`);
}

function publicCache() {
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
}

export async function searchEvents(query: EventQuery, now: Date, limit = PAGE_SIZE): Promise<Page<EventRow>> {
  const [page, splits] = await Promise.all([loadEvents(eventSearchArgs(query, now, limit), query.page), splitEvents()]);
  return { ...page, items: page.items.map((row) => withWholeRun(row, splits.get(row.public_id) ?? [], now)) };
}

async function splitEvents(): Promise<Map<string, OccurrenceTimes[]>> {
  try {
    return new Map((await splitEventsOnce()).map((event) => [event.public_id, event.occurrences]));
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return new Map();
  }
}

const splitEventsOnce = cache(() => loadSplitEvents());

interface SplitEventRow {
  public_id: string;
  events: { event_occurrences: OccurrenceTimes[] } | { event_occurrences: OccurrenceTimes[] }[];
}

async function loadSplitEvents(pageSize = 1000): Promise<{ public_id: string; occurrences: OccurrenceTimes[] }[]> {
  "use cache: remote";
  publicCache();
  const all: { public_id: string; occurrences: OccurrenceTimes[] }[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await publicClient()
      .from("entities")
      .select("public_id, events!inner(event_occurrences(starts_on, ends_on, start_time, end_time))")
      .in("status", ["published", "stale"])
      .eq("kind", "event")
      .order("public_id")
      .range(from, from + pageSize - 1);
    if (error) fail("entities", error);
    const rows = (data ?? []) as unknown as SplitEventRow[];
    all.push(
      ...rows
        .map(({ public_id, events }) => ({ public_id, occurrences: [events].flat().flatMap((event) => event.event_occurrences) }))
        .filter(({ occurrences }) => isSplit(occurrences)),
    );
    if (rows.length < pageSize) return all;
  }
}

async function loadEvents(args: EventSearchArgs, page: number): Promise<Page<EventRow>> {
  "use cache: remote";
  publicCache();
  return loadPage(page, args.params.p_limit, async (limit, offset) => {
    const { data, error } = await publicClient().rpc("search_events", { ...args.params, p_limit: limit, p_offset: offset });
    if (error) fail("search_events", error);
    return (data ?? []) as EventRow[];
  });
}

export async function eventPlaces(city: string): Promise<EventPlace[]> {
  try {
    return await loadEventPlaces(city);
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return [];
  }
}

interface EventPlaceRow {
  public_id: string;
  events: { places: { entities: EventPlace["place"] } } | { places: { entities: EventPlace["place"] } }[];
}

async function loadEventPlaces(city: string, pageSize = 1000): Promise<EventPlace[]> {
  "use cache: remote";
  publicCache();
  const all: EventPlace[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await publicClient()
      .from("entities")
      .select("public_id, cities!inner(slug), events!inner(places!inner(entities!inner(public_id, kind, name)))")
      .eq("kind", "event")
      .in("status", ["published", "stale"])
      .eq("cities.slug", city)
      .order("public_id")
      .range(from, from + pageSize - 1);
    if (error) fail("entities", error);
    const rows = (data ?? []) as unknown as EventPlaceRow[];
    all.push(...rows.flatMap(({ public_id, events }) => [events].flat().map(({ places }) => ({ event_id: public_id, place: places.entities }))));
    if (rows.length < pageSize) return all;
  }
}

async function closuresToday(): Promise<{ closed: ClosedDaysRow[]; today: string }> {
  "use cache: remote";
  publicCache();
  const { data, error } = await publicClient()
    .from("places")
    .select("closed_days_text, entities!inner(public_id)")
    .not("closed_days_text", "is", null);
  if (error) fail("places", error);
  return { closed: (data ?? []) as unknown as ClosedDaysRow[], today: tokyoToday(new Date()) };
}

async function withTodaysClosures<Row extends { public_id: string; hours_text: string | null }>(rows: Row[]): Promise<Row[]> {
  if (rows.length === 0) return rows;
  try {
    const { closed, today } = await closuresToday();
    return withClosures(rows, closed, today);
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return rows;
  }
}

export async function searchPlaces(kind: string, query: PlaceQuery, limit = PAGE_SIZE): Promise<Page<PlaceRow>> {
  const page = await loadPlaces(kind, query, limit);
  return { ...page, items: await withTodaysClosures(page.items) };
}

async function loadPlaces(kind: string, query: PlaceQuery, limit: number): Promise<Page<PlaceRow>> {
  "use cache: remote";
  publicCache();
  return loadPage(query.page, limit, async (p_limit, p_offset) => {
    const { data, error } = await publicClient().rpc("search_places", {
      p_kind: kind,
      p_q: query.q,
      p_cities: query.cities,
      p_areas: query.areas ?? [],
      p_categories: query.categories,
      p_amenities: query.amenities,
      p_free: query.fee === null ? null : query.fee === "free",
      p_sort: query.sort,
      p_limit,
      p_offset,
    });
    if (error) fail("search_places", error);
    return (data ?? []) as PlaceRow[];
  });
}

export async function featuredPlaces(): Promise<FeaturedPlaces> {
  try {
    const { facility, spot } = await loadFeaturedPlaces();
    return { facility: await withTodaysClosures(facility), spot: await withTodaysClosures(spot) };
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return { facility: [], spot: [] };
  }
}

async function loadFeaturedPlaces(): Promise<FeaturedPlaces> {
  "use cache: remote";
  publicCache();
  const { data, error } = await publicClient()
    .from("places")
    .select(
      "address, hours_text, fee_text, is_free, place_amenities(amenity, value), entities!inner(public_id, name, kind, cities(slug, name), categories(name), entity_areas(areas(slug, name)))",
    )
    .in("entities.status", ["published", "stale"])
    .in("entities.public_id", Object.values(FEATURED_PLACES).flat().map(({ id }) => id));
  if (error) fail("places", error);
  return toFeaturedPlaces((data ?? []) as unknown as FeaturedRow[]);
}

export async function nearbyPlaces(publicId: string, category: string, limit = 6): Promise<NearbyPlaceRow[]> {
  return withTodaysClosures(await loadNearbyPlaces(publicId, category, limit));
}

async function loadNearbyPlaces(publicId: string, category: string, limit: number): Promise<NearbyPlaceRow[]> {
  "use cache: remote";
  publicCache();
  const { data, error } = await publicClient().rpc("nearby_places", { p_public_id: publicId, p_category: category, p_limit: limit });
  if (error) fail("nearby_places", error);
  return (data ?? []) as NearbyPlaceRow[];
}

async function loadListParks(): Promise<Park[]> {
  "use cache: remote";
  publicCache();
  const { data, error } = await publicClient()
    .from("places")
    .select(
      "address, location, is_free, place_amenities(amenity, value), entities!inner(public_id, name, matched:field_origins->latitude->>matched, cities(slug, name, sort_order), categories!inner(slug))",
    )
    .in("entities.status", ["published", "stale"])
    .eq("entities.kind", "spot")
    .eq("entities.categories.slug", "park");
  if (error) fail("places", error);
  return toParks((data ?? []) as unknown as ParkRow[]);
}

async function loadListFacilities(pageSize = 1000): Promise<FacilityRow[]> {
  "use cache: remote";
  publicCache();
  const all: FacilityRow[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await publicClient()
      .from("entities")
      .select("public_id, name, cities(slug, name, sort_order), categories(slug, name, sort_order)")
      .in("status", ["published", "stale"])
      .eq("kind", "facility")
      .order("public_id")
      .range(from, from + pageSize - 1);
    if (error) fail("entities", error);
    const rows = (data ?? []) as unknown as FacilityRow[];
    all.push(...rows);
    if (rows.length < pageSize) return all;
  }
}

export async function placePosition(publicId: string): Promise<PlacePosition | null> {
  "use cache: remote";
  publicCache();
  const { data, error } = await publicClient()
    .from("places")
    .select("location, entities!inner(matched:field_origins->latitude->>matched)")
    .in("entities.status", ["published", "stale"])
    .eq("entities.public_id", publicId)
    .limit(1)
    .maybeSingle();
  if (error) fail("places", error);
  return placePositionFrom(data as unknown as PlacePositionRow | null);
}

export interface EntityDetail {
  public_id: string;
  kind: "event" | "facility" | "spot" | "workspace";
  status: "published" | "stale";
  name: string;
  summary: string | null;
  city: { slug: string; name: string } | null;
  category: { slug: string; name: string } | null;
  areas: { slug: string; name: string }[];
  last_verified_at: string | null;
  last_fetched_at: string | null;
  event: {
    event_status: string;
    venue_name: string | null;
    address: string | null;
    is_free: boolean | null;
    fee_text: string | null;
    audiences: string[];
    official_url: string | null;
    application_url: string | null;
    place_public_id: string | null;
    place_kind: "facility" | "spot" | "workspace" | null;
    occurrences: { starts_on: string; ends_on: string; start_time: string | null; end_time: string | null; days_known?: boolean }[];
  } | null;
  place: {
    address: string | null;
    latitude: number | null;
    longitude: number | null;
    hours_text: string | null;
    closed_days_text: string | null;
    is_free: boolean | null;
    fee_text: string | null;
    reservation_text: string | null;
    conditions_text: string | null;
    access_text: string | null;
    official_url: string | null;
    amenities: Record<string, string>;
  } | null;
  sources: EntitySourceRow[];
}

async function loadGetEntity(publicId: string): Promise<EntityDetail | null> {
  "use cache: remote";
  publicCache();
  const { data, error } = await publicClient().rpc("get_entity", { p_public_id: publicId });
  if (error) fail("get_entity", error);
  return (data as EntityDetail | null) ?? null;
}

export interface Option {
  slug: string;
  name: string;
}

export interface CityOption extends Option {
  parent?: Option | null;
}

async function loadListCities(): Promise<CityOption[]> {
  "use cache: remote";
  publicCache();
  const { data, error } = await publicClient().from("cities").select("slug, name").order("sort_order");
  if (error) fail("cities", error);
  return data ?? [];
}

async function loadListCategories(kind: string): Promise<Option[]> {
  "use cache: remote";
  publicCache();
  const { data, error } = await publicClient()
    .from("categories")
    .select("slug, name")
    .eq("kind", kind)
    .order("sort_order");
  if (error) fail("categories", error);
  return data ?? [];
}

export interface IndexableEntity {
  public_id: string;
  kind: "event" | "facility" | "spot" | "workspace";
}

const SITEMAP_KINDS = ["event", "facility", "spot", "workspace"];

export async function listIndexableEntities(pageSize = 1000): Promise<IndexableEntity[]> {
  "use cache: remote";
  publicCache();
  const now = new Date();
  const all: IndexableEntity[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await publicClient()
      .from("entities")
      .select("public_id, kind, events(event_occurrences(ends_on))")
      .in("status", ["published", "stale"])
      .in("kind", SITEMAP_KINDS)
      .order("public_id")
      .range(from, from + pageSize - 1);
    if (error) fail("entities", error);
    const rows = (data ?? []) as unknown as (IndexableEntity & ListedEntity)[];
    all.push(
      ...rows
        .filter((row) => isListed(row, now))
        .map(({ public_id, kind }) => ({ public_id, kind })),
    );
    if (rows.length < pageSize) return all;
  }
}

interface ContentChange {
  public_id: string;
  changed_at: string;
}

async function loadContentChanges(pageSize = 1000): Promise<ContentChange[]> {
  "use cache: remote";
  publicCache();
  const all: ContentChange[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await publicClient()
      .rpc("entity_content_changes")
      .select("public_id, changed_at")
      .order("public_id")
      .range(from, from + pageSize - 1);
    if (error) fail("entity_content_changes", error);
    const rows = (data ?? []) as ContentChange[];
    all.push(...rows);
    if (rows.length < pageSize) return all;
  }
}

export async function contentChangedAt(): Promise<Map<string, string>> {
  try {
    return new Map((await loadContentChanges()).map((row) => [row.public_id, row.changed_at]));
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return new Map();
  }
}

interface CalendarRow extends Pick<CalendarEvent, "public_id" | "name"> {
  cities: { name: string } | null;
  categories: { slug: string } | null;
  events: (Pick<CalendarEvent, "is_free" | "event_status"> & { event_occurrences: CalendarEvent["occurrences"] })[];
}

export async function calendarEvents(now: Date): Promise<CalendarEvent[]> {
  const [events, splits] = await Promise.all([loadCalendarEvents(calendarRange(now)), splitEvents()]);
  return events.map((event) => ({ ...event, occurrences: splits.get(event.public_id) ?? event.occurrences }));
}

async function loadCalendarEvents({ from: firstDay, to: lastDay }: DateRange, pageSize = 1000): Promise<CalendarEvent[]> {
  "use cache: remote";
  publicCache();
  const all: CalendarEvent[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await publicClient()
      .from("entities")
      .select("public_id, name, cities(name), categories(slug), events!inner(is_free, event_status, event_occurrences!inner(starts_on, ends_on, start_time, end_time))")
      .in("status", ["published", "stale"])
      .eq("kind", "event")
      .lte("events.event_occurrences.starts_on", lastDay)
      .gte("events.event_occurrences.ends_on", firstDay)
      .order("public_id")
      .range(from, from + pageSize - 1);
    if (error) fail("entities", error);
    const rows = (data ?? []) as unknown as CalendarRow[];
    all.push(
      ...rows.flatMap(({ public_id, name, cities, categories, events }) =>
        [events].flat().map(({ is_free, event_status, event_occurrences }) => ({
          public_id,
          name,
          city_name: cities?.name ?? null,
          category_slug: categories?.slug ?? null,
          is_free,
          event_status,
          occurrences: event_occurrences,
        })),
      ),
    );
    if (rows.length < pageSize) return all;
  }
}

export interface Region {
  slug: string;
  name: string;
  region_type: "city" | "area";
  description: string | null;
}

async function loadListRegions(): Promise<Region[]> {
  "use cache: remote";
  publicCache();
  const { data, error } = await publicClient().rpc("list_regions");
  if (error) fail("list_regions", error);
  return (data ?? []) as Region[];
}

export interface RegionCount {
  kind: string;
  category_slug: string | null;
  category_name: string | null;
  count: number;
}

async function loadRegionCounts(slug: string): Promise<RegionCount[]> {
  "use cache: remote";
  publicCache();
  const { data, error } = await publicClient().rpc("region_counts", { p_slug: slug });
  if (error) fail("region_counts", error);
  return (data ?? []) as RegionCount[];
}

export const getEntity = cache(loadGetEntity);

export const listParks = cache(loadListParks);

export const listFacilities = cache(loadListFacilities);

export const listRegions = cache(loadListRegions);

export const regionCounts = cache(loadRegionCounts);

export const listCities = cache(loadListCities);

export const listCategories = cache(loadListCategories);
