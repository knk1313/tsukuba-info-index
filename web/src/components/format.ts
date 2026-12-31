const dateFormatter = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  timeZone: "Asia/Tokyo",
});

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateFormatter.format(date);
}

export type EventSchedule =
  | { kind: "allDay"; date: string }
  | { kind: "period"; start: string; end: string; daysUnknown?: boolean; hours?: { from: string; to: string } }
  | { kind: "timed"; start: string; end?: string | null };

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

const tokyoParts = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Tokyo",
});

interface TokyoDate {
  year: number;
  month: number;
  day: number;
  weekday: string;
  time: string;
}

export function parseInstant(iso: string): Date | null {
  const date = new Date(DATE_ONLY.test(iso) ? `${iso}T00:00:00+09:00` : iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

function inTokyo(date: Date): TokyoDate {
  const parts = Object.fromEntries(tokyoParts.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    weekday: parts.weekday,
    time: `${parts.hour}:${parts.minute}`,
  };
}

export function startOfTokyoDay(date: Date): Date {
  const { year, month, day } = inTokyo(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  return new Date(`${year}-${pad(month)}-${pad(day)}T00:00:00+09:00`);
}

export function endOfTokyoDay(date: Date): Date {
  return new Date(startOfTokyoDay(date).getTime() + DAY_MS);
}

const fullDay = (d: TokyoDate) => `${d.year}/${d.month}/${d.day}(${d.weekday})`;
const shortDay = (d: TokyoDate) => `${d.month}/${d.day}(${d.weekday})`;
const sameDay = (a: TokyoDate, b: TokyoDate) => a.year === b.year && a.month === b.month && a.day === b.day;

export function formatDateTime(iso: string): string {
  const date = parseInstant(iso);
  if (!date) return iso;
  const d = inTokyo(date);
  return `${d.year}/${d.month}/${d.day} ${d.time}`;
}

export function formatEventSchedule(schedule: EventSchedule): string | null {
  if (schedule.kind === "allDay") {
    const date = parseInstant(schedule.date);
    return date ? `${fullDay(inTokyo(date))} 終日` : null;
  }
  const startDate = parseInstant(schedule.start);
  if (!startDate) return null;
  const start = inTokyo(startDate);
  const endIso = schedule.end ?? null;
  const endDate = endIso === null ? null : parseInstant(endIso);
  if (endIso !== null && !endDate) return null;
  const end = endDate ? inTokyo(endDate) : null;
  const endDay = (e: TokyoDate) => (e.year === start.year ? shortDay(e) : fullDay(e));

  if (schedule.kind === "period") {
    if (!end || sameDay(start, end)) return fullDay(start);
    const { hours } = schedule;
    return `${fullDay(start)}〜${endDay(end)}${hours ? ` ${hours.from}〜${hours.to}` : ""}`;
  }
  const from = `${fullDay(start)} ${start.time}〜`;
  if (!end) return from;
  return sameDay(start, end) ? `${from}${end.time}` : `${from}${endDay(end)} ${end.time}`;
}

export function toDateInputValue(iso: string): string {
  if (DATE_ONLY.test(iso)) return iso;
  const date = parseInstant(iso);
  if (!date) return "";
  const { year, month, day } = inTokyo(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year}-${pad(month)}-${pad(day)}`;
}
