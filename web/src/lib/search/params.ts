import { DATE_PRESETS, type DatePreset } from "./dates";

export type RawParams = Readonly<Record<string, string | string[] | undefined>>;

export const PAGE_SIZE = 20;

export const EVENT_SORTS = [
  { value: "date", label: "開催日が近い順" },
  { value: "new", label: "新着順" },
] as const;

export const PLACE_SORTS = [
  { value: "name", label: "地域と名前の順" },
  { value: "new", label: "新着順" },
] as const;

export const PLACE_AMENITY_FILTERS = [
  { value: "playground", label: "遊具あり" },
  { value: "sandbox", label: "砂場あり" },
  { value: "wifi", label: "Wi-Fiあり" },
  { value: "power", label: "電源あり" },
  { value: "parking", label: "駐車場あり" },
  { value: "food_allowed", label: "飲食できる" },
  { value: "private_room", label: "個室あり" },
] as const;

export type PlaceAmenityFilter = (typeof PLACE_AMENITY_FILTERS)[number]["value"];

export interface EventQuery {
  q: string | null;
  cities: string[];
  areas?: string[];
  place?: string;
  categories: string[];
  date: DatePreset | null;
  fee: "free" | "paid" | null;
  sort: "date" | "new";
  page: number;
}

export interface PlaceQuery {
  q: string | null;
  cities: string[];
  areas?: string[];
  categories: string[];
  amenities: string[];
  fee: "free" | "paid" | null;
  sort: "name" | "new";
  page: number;
}

const SLUG = /^[a-z0-9-]{1,40}$/;

function all(params: RawParams, name: string): string[] {
  const value = params[name];
  if (value === undefined) return [];
  return typeof value === "string" ? [value] : [...value];
}

function first(params: RawParams, name: string): string | null {
  return all(params, name)[0] ?? null;
}

function slugs(params: RawParams, name: string): string[] {
  return [...new Set(all(params, name).filter((v) => SLUG.test(v)))];
}

function keyword(params: RawParams): string | null {
  const value = first(params, "q")?.trim().slice(0, 100) ?? "";
  return value === "" ? null : value;
}

function page(params: RawParams): number {
  const value = Number(first(params, "page"));
  return Number.isInteger(value) && value >= 1 && value <= 1000 ? value : 1;
}

export function parseEventQuery(params: RawParams): EventQuery {
  const date = first(params, "date");
  const fee = first(params, "fee");
  return {
    q: keyword(params),
    cities: slugs(params, "city"),
    categories: slugs(params, "category"),
    date: DATE_PRESETS.includes(date as DatePreset) ? (date as DatePreset) : null,
    fee: fee === "free" || fee === "paid" ? fee : null,
    sort: first(params, "sort") === "new" ? "new" : "date",
    page: page(params),
  };
}

export function parsePlaceQuery(params: RawParams): PlaceQuery {
  const allowed = new Set<string>(PLACE_AMENITY_FILTERS.map((a) => a.value));
  return {
    q: keyword(params),
    cities: slugs(params, "city"),
    categories: slugs(params, "category"),
    amenities: [...new Set(all(params, "amenity").filter((a) => allowed.has(a)))],
    fee: first(params, "fee") === "free" || first(params, "fee") === "paid" ? (first(params, "fee") as "free" | "paid") : null,
    sort: first(params, "sort") === "new" ? "new" : "name",
    page: page(params),
  };
}

export function toSearchParams(params: RawParams): URLSearchParams {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    for (const v of value === undefined ? [] : typeof value === "string" ? [value] : value) search.append(name, v);
  }
  return search;
}

export function pageHref(path: string, params: RawParams, target: number): string {
  const next = toSearchParams(params);
  next.delete("page");
  if (target > 1) next.set("page", String(target));
  const query = next.toString();
  return query ? `${path}?${query}` : path;
}

export function hasConditions(params: RawParams): boolean {
  return Object.keys(params).some((name) => name !== "page" && all(params, name).length > 0);
}
