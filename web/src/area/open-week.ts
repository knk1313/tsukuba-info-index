export interface OpenSlot {
  from: number;
  to: number;
}

export interface OpenDay {
  slots: readonly OpenSlot[];
  closed: boolean;
  note: string | null;
}

export interface HoursBand {
  label: string | null;
  slots: readonly OpenSlot[];
}

export const WEEKDAY_NAMES = ["日", "月", "火", "水", "木", "金", "土"] as const;
export const BAND_AXIS = { from: 6, to: 24 };

export const FROM_MONDAY = [1, 2, 3, 4, 5, 6, 0];
const TICK_HOURS = 3;

export function chartAxis(week: readonly OpenDay[]): { from: number; to: number; ticks: number[] } {
  const slots = week.flatMap((day) => day.slots);
  const step = TICK_HOURS * 60;
  const from = Math.floor(Math.min(...slots.map((slot) => slot.from)) / step) * TICK_HOURS;
  const to = Math.ceil(Math.max(...slots.map((slot) => slot.to)) / step) * TICK_HOURS;
  return { from, to, ticks: Array.from({ length: (to - from) / TICK_HOURS + 1 }, (_, index) => from + index * TICK_HOURS) };
}

export function dayNames(days: readonly number[]): string {
  const positions = days.map((day) => FROM_MONDAY.indexOf(day)).sort((a, b) => a - b);
  const names = positions.map((position) => WEEKDAY_NAMES[FROM_MONDAY[position]]);
  const joined = positions.length > 2 && positions[positions.length - 1] - positions[0] === positions.length - 1;
  return joined ? `${names[0]}〜${names[names.length - 1]}` : names.join("・");
}

export function sameDays<T>(days: readonly T[], key: (day: T) => string): number[][] {
  const groups = new Map<string, number[]>();
  for (const day of FROM_MONDAY) groups.set(key(days[day]), [...(groups.get(key(days[day])) ?? []), day]);
  return [...groups.values()];
}

export function clock(time: number): string {
  return `${Math.floor(time / 60)}:${String(time % 60).padStart(2, "0")}`;
}

function slotWords(slots: readonly OpenSlot[]): string {
  return slots.map((slot) => `${clock(slot.from)}〜${clock(slot.to)}`).join("、");
}

export function weekWords(week: readonly OpenDay[]): string {
  const rank = ({ slots, closed, note }: OpenDay) => (closed ? 2 : slots.length === 0 ? 3 : note ? 1 : 0);
  return sameDays(week, (day) => JSON.stringify(day))
    .sort(([a], [b]) => rank(week[a]) - rank(week[b]))
    .map((days) => {
      const { slots, closed, note } = week[days[0]];
      return `${dayNames(days)}曜日は${closed ? "休み" : slotWords(slots) || "記載なし"}${note ? `（${note}）` : ""}。`;
    })
    .join("");
}
