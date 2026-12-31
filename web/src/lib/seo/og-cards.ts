import { EVENT_STATUS_BADGES } from "@/components/EventCard";
import { amenityLabel, type PlaceAmenityKey } from "@/components/amenities";
import { formatEventSchedule } from "@/components/format";
import { holidayName } from "../holidays";
import { eventSchedule, eventStatus, isOver, placeAmenities, shownOccurrences, wholeRun, type OccurrenceTimes } from "../search/mappers";
import type { EntityDetail } from "../search/repository";

export const MORE_DAYS = "ほかの日もあり";
export const FREE = "無料";
export const ENDED = EVENT_STATUS_BADGES.ended.label;

export type DayTone = "saturday" | "off" | "weekday";

export interface LeafDay {
  date: string;
  weekday: string;
  tone: DayTone;
}

export type Leaf =
  | { kind: "dates"; years: string; from: LeafDay; to: LeafDay | null; more: boolean; ended: boolean }
  | { kind: "status"; lines: string[]; tone: "danger" | "warning" };

export interface EventShareCard {
  kind: "event";
  name: string;
  leaf: Leaf | null;
  time: string | null;
  venue: string | null;
  city: string | null;
  free: boolean;
  alt: string;
}

export interface PlaceShareCard {
  kind: "place";
  name: string;
  caption: string;
  amenities: PlaceAmenityKey[];
  alt: string;
}

export type ShareCard = EventShareCard | PlaceShareCard;

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

const listed = (parts: readonly (string | null | false)[]) => parts.filter(Boolean).join("、");

function leafDay(isoDate: string): LeafDay {
  const [, month, day] = isoDate.split("-").map(Number);
  const weekday = new Date(`${isoDate}T00:00:00Z`).getUTCDay();
  const holiday = holidayName(isoDate) !== null;
  return {
    date: `${month}/${day}`,
    weekday: `${WEEKDAYS[weekday]}${holiday ? "・祝" : ""}`,
    tone: holiday || weekday === 0 ? "off" : weekday === 6 ? "saturday" : "weekday",
  };
}

function yearsLabel(startsOn: string, endsOn: string): string {
  const [first, last] = [startsOn.slice(0, 4), endsOn.slice(0, 4)];
  return first === last ? `${first}年` : `${first}〜${last}年`;
}

function datesLeaf(occurrences: readonly OccurrenceTimes[], now: Date): { leaf: Leaf; main: OccurrenceTimes } | null {
  const { shown, extra } = shownOccurrences(occurrences, now);
  const main = wholeRun(occurrences, now);
  if (!main) return null;
  const ended = isOver(occurrences, now);
  const otherDays = extra > 0 || shown.some((o) => o.starts_on < main.starts_on || o.ends_on > main.ends_on);
  const leaf: Leaf = {
    kind: "dates",
    years: yearsLabel(main.starts_on, main.ends_on),
    from: leafDay(main.starts_on),
    to: main.starts_on === main.ends_on ? null : leafDay(main.ends_on),
    more: !ended && otherDays,
    ended,
  };
  return { leaf, main };
}

function statusLeaf(status: "cancelled" | "rescheduled"): Leaf {
  return {
    kind: "status",
    lines: EVENT_STATUS_BADGES[status].label.match(/.{1,2}/gu) ?? [],
    tone: status === "cancelled" ? "danger" : "warning",
  };
}

export function eventShareCard(entity: EntityDetail, now: Date): EventShareCard {
  const event = entity.event;
  const status = eventStatus(event?.event_status ?? "scheduled");
  const changed = status === "cancelled" || status === "rescheduled" ? statusLeaf(status) : null;
  const dated = changed ? null : datesLeaf(event?.occurrences ?? [], now);
  const leaf = changed ?? dated?.leaf ?? null;
  const main = dated?.main ?? null;
  const venue = event?.venue_name?.trim() || null;
  const city = entity.city?.name ?? null;
  const free = event?.is_free === true && status !== "cancelled";
  const when = main ? formatEventSchedule(eventSchedule(main.starts_on, main.ends_on, main.start_time, null, main.days_known)) : null;
  return {
    kind: "event",
    name: entity.name,
    leaf,
    time: main?.start_time && main.starts_on === main.ends_on ? `${main.start_time.slice(0, 5)}〜` : null,
    venue,
    city,
    free,
    alt: listed([
      entity.name,
      leaf?.kind === "status" ? leaf.lines.join("") : when,
      leaf?.kind === "dates" && leaf.more && MORE_DAYS,
      leaf?.kind === "dates" && leaf.ended && ENDED,
      venue,
      city,
      free && FREE,
    ]),
  };
}

export function placeShareCard(entity: EntityDetail, label: string): PlaceShareCard {
  const caption = [entity.city?.name, entity.category?.name ?? label].filter(Boolean).join("・");
  const amenities = placeAmenities(entity.place?.amenities ?? null, entity.place?.is_free ?? null)
    .filter(({ value }) => value === "yes")
    .map(({ key }) => key);
  return {
    kind: "place",
    name: entity.name,
    caption,
    amenities,
    alt: listed([entity.name, caption, ...amenities.map((key) => amenityLabel(key, "yes"))]),
  };
}
