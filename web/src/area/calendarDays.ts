export const CALENDAR_PATH = "/calendar";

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

export const monthDay = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;
