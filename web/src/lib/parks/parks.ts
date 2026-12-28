import { readPoint, type Point } from "./point";

export const PARK_MAP_PATH = "/spots/map";
export const PARK_MAP_LABEL = "公園マップ";

export const PARK_FEATURES = ["playground", "sandbox", "parking", "free"] as const;
export type ParkFeature = (typeof PARK_FEATURES)[number];

export const FEATURE_LABELS: Record<ParkFeature, string> = {
  playground: "遊具",
  sandbox: "砂場",
  parking: "駐車場",
  free: "無料",
};

const UNKNOWN_LABELS: Record<ParkFeature, string> = { ...FEATURE_LABELS, free: "料金" };

export function unknownFeatureNote(features: readonly ParkFeature[]): string | null {
  const labels = PARK_FEATURES.filter((feature) => features.includes(feature)).map((feature) => `「${UNKNOWN_LABELS[feature]}」`);
  return labels.length > 0 ? `${labels.join("")}の情報がない公園は、結果に含めていません。` : null;
}

interface City {
  slug: string;
  name: string;
}

export interface ParkRow {
  address: string | null;
  location: unknown;
  is_free: boolean | null;
  place_amenities: { amenity: string; value: string }[];
  entities: { public_id: string; name: string; matched: string | null; cities: (City & { sort_order: number }) | null };
}

export interface Park {
  id: string;
  name: string;
  city: City | null;
  address: string | null;
  point: Point | null;
  approximate: boolean;
  features: ParkFeature[];
}

export type PlacedPark = Park & { point: Point };

export const isPlaced = (park: Park): park is PlacedPark => park.point !== null;

export interface ParkFilter {
  city: string | null;
  features: readonly ParkFeature[];
}

export const NO_FILTER: ParkFilter = { city: null, features: [] };

function toPark({ address, location, is_free, place_amenities, entities }: ParkRow): Park {
  const point = readPoint(location);
  const known = new Set(place_amenities.filter(({ value }) => value === "yes").map(({ amenity }) => amenity));
  return {
    id: entities.public_id,
    name: entities.name,
    city: entities.cities && { slug: entities.cities.slug, name: entities.cities.name },
    address,
    point,
    approximate: point !== null && entities.matched === "address",
    features: PARK_FEATURES.filter((feature) => (feature === "free" ? is_free === true : known.has(feature))),
  };
}

export function toParks(rows: readonly ParkRow[]): Park[] {
  const order = (row: ParkRow) => row.entities.cities?.sort_order ?? Infinity;
  return [...rows]
    .sort((a, b) => (order(a) === order(b) ? a.entities.name.localeCompare(b.entities.name, "ja") : order(a) - order(b)))
    .map(toPark);
}

export function filterParks(parks: readonly Park[], { city, features }: ParkFilter): Park[] {
  return parks.filter((park) => (!city || park.city?.slug === city) && features.every((feature) => park.features.includes(feature)));
}

export function byCity(parks: readonly Park[]): { slug: string | null; name: string; parks: Park[] }[] {
  const groups = new Map<string | null, { slug: string | null; name: string; parks: Park[] }>();
  for (const park of parks) {
    const slug = park.city?.slug ?? null;
    const group = groups.get(slug) ?? { slug, name: park.city?.name ?? "そのほか", parks: [] };
    group.parks.push(park);
    groups.set(slug, group);
  }
  return [...groups.values()];
}

export function cityCounts(parks: readonly Park[], features: readonly ParkFeature[]): (City & { count: number })[] {
  return byCity(parks).flatMap(({ slug, name, parks: own }) =>
    slug ? [{ slug, name, count: filterParks(own, { city: null, features }).length }] : [],
  );
}

export function parkMapHref(city?: string): string {
  return city ? `${PARK_MAP_PATH}?city=${encodeURIComponent(city)}` : PARK_MAP_PATH;
}

export function cityFromSearch(search: string, known: readonly string[]): string | null {
  const city = new URLSearchParams(search).get("city");
  return city && known.includes(city) ? city : null;
}
