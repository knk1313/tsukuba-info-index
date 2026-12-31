import type {
  EventFee,
  EventSchedule,
  EventSummary,
  PlaceAmenity,
  PlaceAmenityKey,
  PlaceSummary,
  Source,
} from "@/components";
import { feeDetail } from "@/lib/fee";
import type { PlaceKind } from "@/lib/places";
import { addDays, endDay, tokyoToday } from "./dates";

export interface EventRow {
  public_id: string;
  name: string;
  city_name: string | null;
  category_name: string | null;
  venue_name: string | null;
  is_free: boolean | null;
  fee_text: string | null;
  event_status: string;
  next_starts_on: string;
  next_ends_on: string;
  next_start_time: string | null;
  next_end_time: string | null;
  audiences: string[] | null;
  last_verified_at: string | null;
  source_names: string[] | null;
  total_count: number;
}

export interface PlaceRow {
  public_id: string;
  name: string;
  city_name: string | null;
  category_name: string | null;
  area_names: string[] | null;
  address: string | null;
  hours_text: string | null;
  usual_hours_text?: string;
  fee_text: string | null;
  is_free: boolean | null;
  amenities: Record<string, string> | null;
  last_verified_at: string | null;
  source_names: string[] | null;
  total_count: number;
}

export type PlaceCardRow = Omit<PlaceRow, "last_verified_at" | "source_names" | "total_count">;

const AMENITY_KEYS: Record<string, PlaceAmenityKey> = {
  playground: "playground",
  sandbox: "sandbox",
  wifi: "wifi",
  power: "power",
  parking: "parking",
  food_allowed: "food",
  private_room: "privateRoom",
};

function hhmm(time: string): string {
  return time.slice(0, 5);
}

export function eventSchedule(
  startsOn: string,
  endsOn: string,
  startTime: string | null,
  endTime: string | null,
  daysKnown = true,
): EventSchedule {
  if (startTime && startsOn === endsOn) {
    return {
      kind: "timed",
      start: `${startsOn}T${hhmm(startTime)}:00+09:00`,
      end: endTime ? `${endDay(startsOn, endsOn, startTime, endTime)}T${hhmm(endTime)}:00+09:00` : null,
    };
  }
  return { kind: "period", start: startsOn, end: endsOn, ...(startsOn !== endsOn && !daysKnown && { daysUnknown: true }) };
}

export interface OccurrenceTimes {
  starts_on: string;
  ends_on: string;
  start_time: string | null;
  end_time: string | null;
  days_known?: boolean;
}

function hasEnded(o: OccurrenceTimes, now: Date): boolean {
  const schedule = eventSchedule(o.starts_on, o.ends_on, o.start_time, o.end_time);
  if (schedule.kind === "timed" && schedule.end) return Date.parse(schedule.end) <= now.getTime();
  return o.ends_on < tokyoToday(now);
}

export function currentOccurrences<T extends OccurrenceTimes>(occurrences: readonly T[], now: Date): T[] {
  const open = occurrences.filter((o) => !hasEnded(o, now));
  return open.length ? open : occurrences.filter((o) => o.ends_on >= tokyoToday(now));
}

export function eventFee(isFree: boolean | null, feeText: string | null): EventFee | null {
  if (isFree === true) return { kind: "free" };
  if (isFree === false) return { kind: "paid", amount: null, note: feeDetail("有料", feeText) };
  return null;
}

export function eventStatus(status: string): EventSummary["status"] {
  if (status === "cancelled") return "cancelled";
  if (status === "postponed") return "rescheduled";
  return "scheduled";
}

export function isOver(occurrences: readonly OccurrenceTimes[], now: Date): boolean {
  return occurrences.length > 0 && occurrences.every((o) => hasEnded(o, now));
}

const SHOWN_OCCURRENCES = 10;

export interface ShownOccurrences<T> {
  shown: T[];
  extra: number;
  main: T | null;
}

export function shownOccurrences<T extends OccurrenceTimes>(occurrences: readonly T[], now: Date): ShownOccurrences<T> {
  if (isOver(occurrences, now)) {
    const shown = [...occurrences].sort((a, b) => a.ends_on.localeCompare(b.ends_on)).slice(-SHOWN_OCCURRENCES);
    return { shown, extra: 0, main: shown.at(-1) ?? null };
  }
  const current = currentOccurrences(occurrences, now);
  const shown = current.slice(0, SHOWN_OCCURRENCES);
  return { shown, extra: Math.max(0, current.length - SHOWN_OCCURRENCES), main: shown[0] ?? null };
}

const lastDay = (days: readonly OccurrenceTimes[]) => days.map((o) => o.ends_on).sort().at(-1) ?? "";

function runsOf<T extends OccurrenceTimes>(occurrences: readonly T[]): T[][] {
  const near: T[][] = [];
  for (const next of [...occurrences].sort((a, b) => a.starts_on.localeCompare(b.starts_on))) {
    const run = near.at(-1);
    if (run && next.starts_on <= addDays(lastDay(run), 2)) run.push(next);
    else near.push([next]);
  }
  return near.flatMap((days) => (days.some((o) => o.starts_on !== o.ends_on) ? [days] : days.map((o) => [o])));
}

export function widened<T extends OccurrenceTimes>(part: T, occurrences: readonly OccurrenceTimes[]): T {
  const run = runsOf(occurrences).find((days) => days.some((o) => o.starts_on === part.starts_on && o.ends_on === part.ends_on));
  return run && run.length > 1 ? { ...part, starts_on: run[0].starts_on, ends_on: lastDay(run) } : part;
}

export function wholeRun<T extends OccurrenceTimes>(occurrences: readonly T[], now: Date): T | null {
  const { main } = shownOccurrences(occurrences, now);
  return main && widened(main, occurrences);
}

export function runUntilOver<T extends OccurrenceTimes>(part: T, occurrences: readonly OccurrenceTimes[], now: Date): T {
  return hasEnded(part, now) ? part : widened(part, occurrences);
}

export function withWholeRun(row: EventRow, occurrences: readonly OccurrenceTimes[], now: Date): EventRow {
  const part = { starts_on: row.next_starts_on, ends_on: row.next_ends_on, start_time: row.next_start_time, end_time: row.next_end_time };
  const run = runUntilOver(part, occurrences, now);
  return { ...row, next_starts_on: run.starts_on, next_ends_on: run.ends_on };
}

export function isSplit(occurrences: readonly OccurrenceTimes[]): boolean {
  return runsOf(occurrences).some((days) => days.length > 1);
}

export interface HeadingDate {
  startsOn: string;
  endsOn: string;
  ended: boolean;
}

export function headingDate(occurrences: readonly OccurrenceTimes[], status: string, now: Date): HeadingDate | null {
  const run = wholeRun(occurrences, now);
  if (eventStatus(status) !== "scheduled" || !run) return null;
  return { startsOn: run.starts_on, endsOn: run.ends_on, ended: isOver(occurrences, now) };
}

export interface ListedEntity {
  kind: string;
  events: { event_occurrences: { ends_on: string }[] }[];
}

export function isListed(entity: ListedEntity, now: Date): boolean {
  const days = entity.events.flatMap((event) => event.event_occurrences);
  return days.length === 0 || days.some((day) => day.ends_on >= tokyoToday(now));
}

export function eventPath(publicId: string): string {
  return `/events/${encodeURIComponent(publicId)}`;
}

export function placePath(kind: string, publicId: string): string {
  const base = kind === "facility" ? "facilities" : kind === "spot" ? "spots" : "workspaces";
  return `/${base}/${encodeURIComponent(publicId)}`;
}

export function toEventSummary(row: EventRow): EventSummary {
  return {
    id: row.public_id,
    title: row.name,
    href: eventPath(row.public_id),
    schedule: eventSchedule(row.next_starts_on, row.next_ends_on, row.next_start_time, row.next_end_time),
    venue: row.venue_name,
    municipality: row.city_name,
    category: row.category_name,
    fee: eventFee(row.is_free, row.fee_text),
    audiences: row.audiences ?? [],
    status: eventStatus(row.event_status),
  };
}

export function placeAmenities(amenities: Record<string, string> | null, isFree: boolean | null): PlaceAmenity[] {
  const list: PlaceAmenity[] = [];
  for (const [name, key] of Object.entries(AMENITY_KEYS)) {
    const value = amenities?.[name];
    if (value === "yes" || value === "no") list.push({ key, value });
  }
  if (isFree !== null) list.push({ key: "free", value: isFree ? "yes" : "no" });
  return list;
}

const PLAY_FIRST: readonly PlaceAmenityKey[] = ["playground", "sandbox", "free", "parking", "wifi", "power", "food", "privateRoom"];

const DETAIL_ORDER: Record<PlaceKind, readonly PlaceAmenityKey[]> = {
  facility: PLAY_FIRST,
  spot: PLAY_FIRST,
  workspace: ["wifi", "power", "food", "privateRoom", "parking", "free", "playground", "sandbox"],
};

export function orderedAmenities(kind: PlaceKind, amenities: Record<string, string> | null, isFree: boolean | null): PlaceAmenity[] {
  const order = DETAIL_ORDER[kind];
  return placeAmenities(amenities, isFree).sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
}

export interface NearbyPlaceRow extends PlaceCardRow {
  kind: string;
  distance_m: number;
}

export function distanceLabel(meters: number): string {
  const hundreds = Math.max(1, Math.round(meters / 100));
  if (hundreds >= 10) return `約${(hundreds / 10).toFixed(1)}km`;
  return hundreds === 1 ? "約100m以内" : `約${hundreds * 100}m`;
}

export function toPlaceSummary(row: PlaceCardRow, kind: string): PlaceSummary {
  return {
    id: row.public_id,
    name: row.name,
    href: placePath(kind, row.public_id),
    category: row.category_name,
    municipality: row.city_name,
    area: row.area_names?.length ? row.area_names.join("、") : null,
    address: row.address,
    hoursSummary: row.hours_text,
    hoursLabel: "営業時間",
    feeSummary: row.fee_text ?? (row.is_free === true ? "無料" : null),
    amenities: placeAmenities(row.amenities, row.is_free),
  };
}

export interface EntitySourceRow {
  name: string;
  url: string | null;
  retrieved_at: string | null;
  license: string | null;
  attribution: string | null;
}

const LICENSE_URLS: Record<string, string> = {
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/deed.ja",
};

function datasetName(text: string): string {
  return text.replace(/（[^（）]*CC BY[^（）]*）/g, "").replace(/を加工して作成$/, "").trim();
}

export function toSources(rows: readonly EntitySourceRow[]): Source[] {
  return rows.map((row) => {
    const licenseUrl = row.license ? (LICENSE_URLS[row.license] ?? null) : null;
    return {
      name: datasetName(row.attribution || row.name),
      url: row.url,
      retrievedAt: null,
      license: licenseUrl ? `${row.license}を加工` : null,
      licenseUrl,
    };
  });
}
