import { heldDaysUnknown } from "@/components/EventCard";
import { holidayName } from "./holidays";
import { LONG_RUN_DAYS } from "./home";
import { addDays, endDay, endOfMonth, tokyoToday, type DateRange } from "./search/dates";
import { eventPath, eventSchedule, eventStatus, isOver, widened, type OccurrenceTimes } from "./search/mappers";

export const CALENDAR_PATH = "/calendar";
export const STRIP_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface CalendarEvent {
  public_id: string;
  name: string;
  city_name: string | null;
  category_slug: string | null;
  is_free: boolean | null;
  event_status: string;
  occurrences: OccurrenceTimes[];
}

export interface CalendarEntry {
  id: string;
  name: string;
  href: string;
  times: string[];
  city: string | null;
  kids: boolean;
  free: boolean;
  rescheduled: boolean;
}

export interface CalendarDay {
  date: string;
  month: number;
  day: number;
  weekday: number;
  holiday: string | null;
  past: boolean;
  today: boolean;
  entries: CalendarEntry[];
}

export interface CalendarMonth {
  id: string;
  label: string;
  weeks: (CalendarDay | null)[][];
}

export const CALENDAR_VIEWS = ["all", "kids", "free", "kids-free"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

export function viewEntries(entries: readonly CalendarEntry[], view: CalendarView): CalendarEntry[] {
  return entries.filter((e) => (!view.includes("kids") || e.kids) && (!view.includes("free") || e.free));
}

export function viewCount(entries: readonly CalendarEntry[], view: CalendarView): number {
  return viewEntries(entries, view).length;
}

export const DAY_STEPS = [1, 3, 6, 10] as const;

export function dayId(date: string): string {
  return `d-${date}`;
}

export function dayHref(date: string): string {
  return `${CALENDAR_PATH}#${dayId(date)}`;
}

export function calendarRange(now: Date): DateRange {
  const from = tokyoToday(now);
  return { from, to: endOfMonth(addDays(endOfMonth(from), 1)) };
}

const monthLabel = (date: string) => `${Number(date.slice(0, 4))}年${Number(date.slice(5, 7))}月`;

export function monthsLabel(now: Date): string {
  const { from, to } = calendarRange(now);
  return `${monthLabel(from)}・${from.slice(0, 4) === to.slice(0, 4) ? `${Number(to.slice(5, 7))}月` : monthLabel(to)}`;
}

const lengthInDays = (o: OccurrenceTimes) => (Date.parse(o.ends_on) - Date.parse(o.starts_on)) / DAY_MS;
const runsLong = (o: OccurrenceTimes) => lengthInDays(o) > LONG_RUN_DAYS;
export const monthDay = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;
const fullDate = (date: string) => `${date.slice(0, 4)}/${monthDay(date)}`;

export function timeText(o: OccurrenceTimes): string | null {
  if (o.starts_on !== o.ends_on) return `${monthDay(o.starts_on)}〜${monthDay(o.ends_on)}`;
  if (!o.start_time) return null;
  const nextDay = endDay(o.starts_on, o.ends_on, o.start_time, o.end_time) !== o.ends_on;
  return `${o.start_time.slice(0, 5)}〜${nextDay ? "翌" : ""}${o.end_time?.slice(0, 5) ?? ""}`;
}

function toEntry(event: CalendarEvent, times: string[]): CalendarEntry {
  return {
    id: event.public_id,
    name: event.name,
    href: eventPath(event.public_id),
    times,
    city: event.city_name,
    kids: event.category_slug === "kids",
    free: event.is_free === true,
    rescheduled: eventStatus(event.event_status) === "rescheduled",
  };
}

const held = (events: readonly CalendarEvent[]) => events.filter((event) => eventStatus(event.event_status) !== "cancelled");

function sortKey(first: OccurrenceTimes): string {
  if (first.starts_on !== first.ends_on) return `2${first.ends_on}`;
  return first.start_time ? `0${first.start_time}` : "1";
}

function entriesOn(date: string, events: readonly CalendarEvent[], now: Date): CalendarEntry[] {
  return held(events)
    .map((event) => ({
      event,
      sessions: event.occurrences
        .filter((o) => o.starts_on <= date && o.ends_on >= date && !runsLong(o) && !isOver([o], now))
        .map((o) => (o.starts_on === o.ends_on ? o : widened(o, event.occurrences)))
        .sort((a, b) => sortKey(a).localeCompare(sortKey(b))),
    }))
    .filter(({ sessions }) => sessions.length > 0)
    .sort((a, b) => sortKey(a.sessions[0]).localeCompare(sortKey(b.sessions[0])) || a.event.name.localeCompare(b.event.name, "ja"))
    .map(({ event, sessions }) => toEntry(event, [...new Set(sessions.map(timeText).filter((text) => text !== null))]));
}

export function emptyDay(date: string, today: string): CalendarDay {
  const at = new Date(`${date}T00:00:00Z`);
  return {
    date,
    month: at.getUTCMonth() + 1,
    day: at.getUTCDate(),
    weekday: at.getUTCDay(),
    holiday: holidayName(date),
    past: date < today,
    today: date === today,
    entries: [],
  };
}

export function calendarDays(events: readonly CalendarEvent[], now: Date): CalendarDay[] {
  const { from, to } = calendarRange(now);
  const days: CalendarDay[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    days.push({ ...emptyDay(date, from), entries: entriesOn(date, events, now) });
  }
  return days;
}

export function stripDays(days: readonly CalendarDay[]): CalendarDay[] {
  return days.slice(0, STRIP_DAYS);
}

export function longRuns(events: readonly CalendarEvent[], now: Date): CalendarEntry[] {
  const { from, to } = calendarRange(now);
  return held(events)
    .flatMap((event) => {
      const run = event.occurrences
        .filter((o) => runsLong(o) && o.starts_on <= to && o.ends_on >= from && !heldDaysUnknown(eventSchedule(o.starts_on, o.ends_on, null, null)))
        .map((o) => widened(o, event.occurrences))
        .sort((a, b) => a.starts_on.localeCompare(b.starts_on))[0];
      return run ? [{ event, run }] : [];
    })
    .sort((a, b) => a.run.ends_on.localeCompare(b.run.ends_on) || a.event.name.localeCompare(b.event.name, "ja"))
    .map(({ event, run }) => {
      const end = run.starts_on.slice(0, 4) === run.ends_on.slice(0, 4) ? monthDay(run.ends_on) : fullDate(run.ends_on);
      return toEntry(event, [`${fullDate(run.starts_on)}〜${end}`]);
    });
}

export function calendarMonths(days: readonly CalendarDay[]): CalendarMonth[] {
  const today = days[0].date;
  const known = new Map(days.map((day) => [day.date, day]));
  return [...new Set(days.map((day) => day.date.slice(0, 7)))].map((month) => {
    const first = `${month}-01`;
    const cells: (CalendarDay | null)[] = Array.from({ length: new Date(`${first}T00:00:00Z`).getUTCDay() }, () => null);
    for (let date = first; date <= endOfMonth(first); date = addDays(date, 1)) cells.push(known.get(date) ?? emptyDay(date, today));
    while (cells.length % 7 > 0) cells.push(null);
    const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
    return { id: `m-${month}`, label: monthLabel(first), weeks: weeks.filter((week) => week.some((cell) => cell && !cell.past)) };
  });
}
