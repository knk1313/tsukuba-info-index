import { heldDaysUnknown } from "@/components/EventCard";
import type { CalendarDay, CalendarEntry, CalendarEvent } from "./calendar";
import { endDay, resolveDatePreset } from "./search/dates";
import { eventSchedule, eventStatus, isOver, type OccurrenceTimes } from "./search/mappers";

export const WEEKEND_ROWS = 8;

const HOUR = 60;
const NOON = 12 * HOUR;
const MIDNIGHT = 24 * HOUR;
const USUAL_HOURS = { from: 9, to: 18 };
const EARLIEST_HOUR = 6;

export interface TimeAxis {
  from: number;
  to: number;
}

export interface TimeMark {
  left: number;
  width: number | null;
  early: boolean;
  late: boolean;
}

export interface TimedRow extends CalendarEntry {
  marks: TimeMark[];
}

export interface WeekendDay extends Omit<CalendarDay, "entries"> {
  timed: TimedRow[];
  others: CalendarEntry[];
  more: number;
  longRun: boolean;
}

export interface Weekend {
  days: WeekendDay[];
  opened: string;
  axis: TimeAxis;
  total: number;
  kids: number;
}

interface Session {
  start: number;
  end: number | null;
}

interface Row {
  entry: CalendarEntry;
  sessions: Session[];
}

function minutes(time: string): number {
  return Number(time.slice(0, 2)) * HOUR + Number(time.slice(3, 5));
}

function sessionsOn(date: string, occurrences: readonly OccurrenceTimes[], now: Date): Session[] {
  const sessions = occurrences.flatMap((o) => {
    if (o.starts_on !== date || o.ends_on !== date || !o.start_time || isOver([o], now)) return [];
    const start = minutes(o.start_time);
    const nextDay = endDay(date, date, o.start_time, o.end_time) !== date;
    const end = o.end_time ? minutes(o.end_time) + (nextDay ? MIDNIGHT : 0) : start;
    return [{ start, end: end > start ? end : null }];
  });
  const once = new Map(sessions.map((session) => [`${session.start}-${session.end}`, session]));
  return [...once.values()].sort((a, b) => a.start - b.start || (a.end ?? 0) - (b.end ?? 0));
}

function inTurn<T>(first: readonly T[], second: readonly T[]): T[] {
  return Array.from({ length: Math.max(first.length, second.length) }, (_, i) => [first[i], second[i]]).flat().filter((item) => item !== undefined);
}

function chosen(rows: readonly Row[]): Row[] {
  const isMorning = ({ sessions }: Row) => sessions[0].start < NOON;
  const preferred = [rows.filter(({ entry }) => entry.kids), rows.filter(({ entry }) => !entry.kids)].flatMap((group) => {
    const timed = group.filter(({ sessions }) => sessions.length > 0);
    return [...inTurn(timed.filter(isMorning), timed.filter((row) => !isMorning(row))), ...group.filter(({ sessions }) => sessions.length === 0)];
  });
  const kept = new Set(preferred.slice(0, WEEKEND_ROWS));
  return rows.filter((row) => kept.has(row));
}

function fitAxis(sessions: readonly Session[]): TimeAxis {
  const starts = sessions.map(({ start }) => Math.floor(start / HOUR));
  const ends = sessions.map(({ start, end }) => (end === null ? Math.floor(start / HOUR) + 1 : Math.ceil(end / HOUR)));
  return {
    from: Math.max(EARLIEST_HOUR, Math.min(USUAL_HOURS.from, ...starts)),
    to: Math.min(MIDNIGHT / HOUR, Math.max(USUAL_HOURS.to, ...ends)),
  };
}

function toMark({ start, end }: Session, axis: TimeAxis): TimeMark {
  const from = axis.from * HOUR;
  const to = axis.to * HOUR;
  const share = (at: number) => ((Math.min(to, Math.max(from, at)) - from) / (to - from)) * 100;
  const left = share(start);
  return { left, width: end === null || end <= from ? null : share(end) - left, early: start < from, late: end !== null && end > to };
}

function isHeldOn({ from, to }: { from: string; to: string }, event: CalendarEvent, now: Date): boolean {
  return (
    eventStatus(event.event_status) !== "cancelled" &&
    event.occurrences.some((o) => o.starts_on <= to && o.ends_on >= from && !isOver([o], now) && !heldDaysUnknown(eventSchedule(o.starts_on, o.ends_on, o.start_time, o.end_time)))
  );
}

export function weekendTimetable(calendar: readonly CalendarDay[], events: readonly CalendarEvent[], now: Date): Weekend | null {
  const range = resolveDatePreset("weekend", now);
  const days = calendar.filter(({ date }) => date >= range.from && date <= range.to);
  if (days.length === 0) return null;
  const occurrences = new Map(events.map((event) => [event.public_id, event.occurrences]));
  const picked = days.map((day) => ({
    day,
    rows: chosen(day.entries.map((entry) => ({ entry, sessions: sessionsOn(day.date, occurrences.get(entry.id) ?? [], now) }))),
  }));
  const axis = fitAxis(picked.flatMap(({ rows }) => rows.flatMap(({ sessions }) => sessions)));
  const held = events.filter((event) => isHeldOn(range, event, now));
  return {
    days: picked.map(({ day: { entries, ...day }, rows }) => ({
      ...day,
      timed: rows.filter(({ sessions }) => sessions.length > 0).map(({ entry, sessions }) => ({ ...entry, marks: sessions.map((session) => toMark(session, axis)) })),
      others: rows.filter(({ sessions }) => sessions.length === 0).map(({ entry }) => (entry.times.length > 0 ? entry : { ...entry, times: [`${day.month}/${day.day}`] })),
      more: entries.length - rows.length,
      longRun: entries.length === 0 && events.some((event) => isHeldOn({ from: day.date, to: day.date }, event, now)),
    })),
    opened: (days.find(({ entries }) => entries.length > 0) ?? days[0]).date,
    axis,
    total: held.length,
    kids: held.filter((event) => event.category_slug === "kids").length,
  };
}
