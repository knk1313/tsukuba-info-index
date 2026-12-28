export const DATE_PRESETS = ["today", "weekend", "month"] as const;
export type DatePreset = (typeof DATE_PRESETS)[number];

export interface DateRange {
  from: string;
  to: string;
}

const tokyoDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const tokyoWeekday = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tokyo", weekday: "short" });
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function tokyoToday(now: Date): string {
  return tokyoDate.format(now);
}

export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function endDay(startsOn: string, endsOn: string, startTime: string | null, endTime: string | null): string {
  return startsOn === endsOn && startTime && endTime && endTime < startTime ? addDays(endsOn, 1) : endsOn;
}

export function endOfMonth(isoDate: string): string {
  const [year, month] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

export function resolveDatePreset(preset: DatePreset, now: Date): DateRange {
  const today = tokyoToday(now);
  if (preset === "today") return { from: today, to: today };
  if (preset === "month") return { from: today, to: endOfMonth(today) };
  const weekday = WEEKDAYS.indexOf(tokyoWeekday.format(now));
  if (weekday === 0) return { from: today, to: today };
  const saturday = addDays(today, 6 - weekday);
  return { from: saturday, to: addDays(saturday, 1) };
}
