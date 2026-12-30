import { holidayName } from "./holidays";
import { splitHours } from "./place-facts";
import { addDays } from "./search/dates";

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

const FROM_MONDAY = [1, 2, 3, 4, 5, 6, 0];
const WORKDAYS = [1, 2, 3, 4, 5];
const DAY_MINUTES = 24 * 60;
const TICK_HOURS = 3;
const LABEL_LENGTH = 3;

const DAY = "[日月火水木金土]";
const NAMED_DAY = `${DAY}(?:曜日?)?`;
const TIME = "(?:午前|午後)?\\d{1,2}(?::\\d{2}|時(?:\\d{1,2}分|半)?)";
const SPAN = `(?:${TIME})(?:から|〜)\\s*(?:${TIME})(?:まで)?`;
const YEAR_END = "(?:12月(?:2\\d|3[01])日|1月(?:[1-9]|10)日)";
const ONCE = "\\d{1,2}月\\d{1,2}日(?:〜\\d{1,2}日)?";
const NTH = "第\\d(?:・第?\\d)*";

const whole = (...patterns: string[]) => new RegExp(`^(?:${patterns.join("|")})$`);

const HOURS_NOTE = whole(
  "入れ替え制",
  "貸し出しの区分",
  "1回\\d+時間、空いていれば延長できる",
  `最終入[場館]は${TIME}(?:まで)?`,
  `特別開館日は${SPAN}`,
  `別館は${SPAN}`,
  `夜間の利用がある日は${TIME}まで`,
  `夜間は、事前に公民館へ確認すれば${TIME}まで`,
  `${YEAR_END}(?:・\\d日)?は${TIME}まで`,
);

const ON_HOLIDAYS = whole(
  "祝日を除く",
  "祝日(?:の場合|のとき)も",
  "祝日(?:の場合|のとき)は、?(?:その)?(?:翌日|翌平日|次の平日)も?",
  `祝日(?:の場合|のとき)は、?翌週の${DAY}曜日`,
  "祝日(?:の場合|のとき)は、?開[館園]",
);

const IRREGULAR = whole(
  "祝日",
  "祝日の翌日",
  "年末・?年始",
  "夏季",
  `${YEAR_END}(?:〜(?:${YEAR_END}|\\d日))?`,
  ONCE,
  "館内整理日",
  "特別(?:館内)?整理(?:日|期間)",
  "月末整理(?:休館)?日",
  "(?:定期|点検)清掃日",
  "(?:ほかに|展示替えなどの)?臨時の?休館日",
  "芝生の養生の?日",
);

const IRREGULAR_NOTE = whole(
  `${YEAR_END}〜${YEAR_END}`,
  "土・日曜日に当たる場合は開館",
  "月曜日が祝日の場合は?翌日も",
  "祝日が月曜日の場合は翌火曜日も",
);

const NTH_DAY = new RegExp(`^(?:毎月)?(${NTH})(${DAY})曜日$`);
const UPKEEP_NOTE = new RegExp(`^(奇数|偶数|毎)月の?(${NTH})(${DAY})曜日$`);

export function normalize(text: string): string {
  return text.normalize("NFKC").replace(/[~\-–—]/g, "〜").trim().replace(/。$/, "");
}

function minutes(time: string): number | null {
  const match = /^(午前|午後)?(\d{1,2})(?::(\d{2})|時(?:(\d{1,2})分|(半))?)$/.exec(time);
  if (!match) return null;
  const [, half, hourText, colon, kanji, thirty] = match;
  const hour = Number(hourText);
  const minute = thirty ? 30 : Number(colon ?? kanji ?? 0);
  if (minute > 59 || (half && hour > 11)) return null;
  const total = (half === "午後" ? hour + 12 : hour) * 60 + minute;
  return total <= DAY_MINUTES ? total : null;
}

function listedDays(label: string): number[] | null {
  if (label === "平日") return WORKDAYS;
  const text = label.replace(/[・、と]?祝日?$/, "");
  const range = new RegExp(`^(${DAY})(?:曜日?)?〜(${DAY})(?:曜日?)?$`).exec(text);
  if (range) {
    const [start, end] = [range[1], range[2]].map((name) => FROM_MONDAY.findIndex((day) => WEEKDAY_NAMES[day] === name));
    return start < end ? FROM_MONDAY.slice(start, end + 1) : null;
  }
  if (!new RegExp(`^${NAMED_DAY}(?:・?${NAMED_DAY})*$`).test(text)) return null;
  const names = text.replace(/曜日?/g, "").replace(/・/g, "");
  return [...names].map(weekday);
}

interface ReadHours {
  slots: OpenSlot[][];
  named: boolean;
  exact: number[];
}

function readHours(text: string): ReadHours | null {
  const notes: string[] = [];
  let rest = normalize(text).replace(/\(([^()]*)\)/g, (_, note: string) => {
    notes.push(note);
    return "";
  });
  const groups: { label: string; slots: OpenSlot[] }[] = [];
  while (rest) {
    const match = new RegExp(`^[、/\\s]*([^\\d]*?)\\s*(${TIME})(?:から|〜)\\s*(${TIME})(?:まで)?(?=$|[、/\\s])`).exec(rest);
    const [from, to] = match ? [minutes(match[2]), minutes(match[3])] : [null, null];
    if (!match || from === null || to === null || from >= to) return null;
    rest = rest.slice(match[0].length).trimEnd();
    const label = match[1];
    if (label || groups.length === 0) groups.push({ label, slots: [] });
    groups[groups.length - 1].slots.push({ from, to });
  }
  const days = notes.filter((note) => !note.split("。").every((part) => HOURS_NOTE.test(part)));
  if (days.length > 0) {
    if (days.length > 1 || groups.length !== 1 || groups[0].label || groups[0].slots.length > 1) return null;
    groups[0].label = days[0];
  }
  if (groups.length === 0 || (groups.length > 1 && groups.some((group) => !group.label))) return null;
  const slots: OpenSlot[][] = WEEKDAY_NAMES.map(() => []);
  const exact: number[] = [];
  for (const group of groups) {
    const listed = group.label ? listedDays(group.label) : FROM_MONDAY;
    if (!listed || group.slots.some((slot, index) => index > 0 && slot.from < group.slots[index - 1].to)) return null;
    for (const day of listed) {
      if (slots[day].length > 0) return null;
      slots[day] = group.slots;
    }
    if (group.label && group.label !== "平日") exact.push(...listed);
  }
  return { slots, named: Boolean(groups[0].label), exact };
}

export function parseHours(hours: string): OpenSlot[][] | null {
  return readHours(hours)?.slots ?? null;
}

export function outsideBrackets(text: string, separators: string): string[] {
  const parts = [""];
  let depth = 0;
  for (const char of text) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (depth === 0 && separators.includes(char)) parts.push("");
    else parts[parts.length - 1] += char;
  }
  return parts.map((part) => part.trim()).filter(Boolean);
}

const weekday = (name: string) => WEEKDAY_NAMES.indexOf(name as (typeof WEEKDAY_NAMES)[number]);
const nthWeeks = (text: string) => (text.match(/\d/g) ?? []).map(Number);
const nthWords = (weeks: readonly number[]) => `第${[...new Set(weeks)].sort((a, b) => a - b).join("・")}`;

export interface Closings {
  weekly: Map<number, string | null>;
  nth: Map<number, number[]>;
  upkeep: { day: number; weeks: number[]; monthly: boolean }[];
}

function addNth(nth: Closings["nth"], day: number, weeks: readonly number[]) {
  nth.set(day, [...(nth.get(day) ?? []), ...weeks]);
}

export function readClosing(item: string, closings: Closings): boolean {
  const match = /^([^()]+)(?:\(([^()]*)\))?$/.exec(item);
  if (!match) return false;
  const [, name, note] = match;
  if (IRREGULAR.test(name)) {
    const upkeep = UPKEEP_NOTE.exec(note ?? "");
    if (upkeep) closings.upkeep.push({ day: weekday(upkeep[3]), weeks: nthWeeks(upkeep[2]), monthly: upkeep[1] === "毎" });
    return note === undefined || upkeep !== null || IRREGULAR_NOTE.test(note);
  }
  const nth = NTH_DAY.exec(name);
  if (nth) {
    addNth(closings.nth, weekday(nth[2]), nthWeeks(nth[1]));
    return note === undefined || ON_HOLIDAYS.test(note);
  }
  const days = listedDays(name.replace(/^毎週/, ""));
  if (!days || name.includes("祝") || name === "平日") return false;
  const except = note === undefined ? null : new RegExp(`^(${NTH})(${DAY})曜日(?:[・と]祝日)?を除く$`).exec(note);
  if (except && !(days.length === 1 && WEEKDAY_NAMES[days[0]] === except[2])) return false;
  if (note !== undefined && !except && !ON_HOLIDAYS.test(note)) return false;
  for (const day of days) closings.weekly.set(day, except ? `${nthWords(nthWeeks(except[1]))}を除く` : null);
  return true;
}

export function sharesNth(parts: readonly string[]): boolean {
  const names = parts.map((part) => part.replace(/\(.*$/, ""));
  const first = names.findIndex((name) => NTH_DAY.test(name));
  return first >= 0 && names.slice(first + 1).some((name) => listedDays(name) !== null);
}

export function noClosings(): Closings {
  return { weekly: new Map(), nth: new Map(), upkeep: [] };
}

function readClosings(text: string): Closings | null {
  const closings = noClosings();
  for (const sentence of outsideBrackets(normalize(text), "。\n")) {
    const items = outsideBrackets(sentence.replace(/(?:等|は?休(?:館|み)?)$/, ""), "、");
    for (const item of items) {
      if (readClosing(item, closings)) continue;
      const parts = outsideBrackets(item, "・");
      if (parts.length < 2 || sharesNth(parts) || !parts.every((part) => readClosing(part, closings))) return null;
    }
  }
  if ([...closings.nth.keys()].some((day) => closings.weekly.has(day))) return null;
  for (const { day, weeks, monthly } of closings.upkeep) {
    if (closings.weekly.get(day) === null) continue;
    if (closings.weekly.has(day) || !monthly) return null;
    addNth(closings.nth, day, weeks);
  }
  return closings;
}

export function openWeek(hoursText: string | null, closedText: string | null): OpenDay[] | null {
  const { hours, closed } = splitHours(hoursText, closedText);
  const read = hours ? readHours(hours) : null;
  const closings = closed?.trim() ? readClosings(closed) : null;
  if (!read || (closed?.trim() ? !closings : !read.named)) return null;
  const { weekly, nth } = closings ?? { weekly: new Map<number, string | null>(), nth: new Map<number, number[]>() };
  if (read.exact.some((day) => weekly.has(day))) return null;
  const week = read.slots.map((slots, day) => {
    if (weekly.has(day)) return { slots: [], closed: true, note: weekly.get(day) ?? null };
    const weeks = nth.get(day);
    return { slots, closed: false, note: weeks ? `${nthWords(weeks)}は休み` : null };
  });
  return week.some((day) => day.slots.length > 0) ? week : null;
}

export function chartAxis(week: readonly OpenDay[]): { from: number; to: number; ticks: number[] } {
  const slots = week.flatMap((day) => day.slots);
  const step = TICK_HOURS * 60;
  const from = Math.floor(Math.min(...slots.map((slot) => slot.from)) / step) * TICK_HOURS;
  const to = Math.ceil(Math.max(...slots.map((slot) => slot.to)) / step) * TICK_HOURS;
  return { from, to, ticks: Array.from({ length: (to - from) / TICK_HOURS + 1 }, (_, index) => from + index * TICK_HOURS) };
}

function dayNames(days: readonly number[]): string {
  const positions = days.map((day) => FROM_MONDAY.indexOf(day)).sort((a, b) => a - b);
  const names = positions.map((position) => WEEKDAY_NAMES[FROM_MONDAY[position]]);
  const joined = positions.length > 2 && positions[positions.length - 1] - positions[0] === positions.length - 1;
  return joined ? `${names[0]}〜${names[names.length - 1]}` : names.join("・");
}

function sameDays<T>(days: readonly T[], key: (day: T) => string): number[][] {
  const groups = new Map<string, number[]>();
  for (const day of FROM_MONDAY) groups.set(key(days[day]), [...(groups.get(key(days[day])) ?? []), day]);
  return [...groups.values()];
}

export function hoursBands(hours: string | null | undefined): HoursBand[] | null {
  const slots = hours ? parseHours(hours) : null;
  if (!slots || slots.flat().some((slot) => slot.from < BAND_AXIS.from * 60)) return null;
  const bands = sameDays(slots, (day) => JSON.stringify(day))
    .filter(([day]) => slots[day].length > 0)
    .map((days) => {
      const names = dayNames(days);
      const label = days.length === 7 ? null : names === "月〜金" ? "平日" : names === "土・日" ? "土日" : names;
      return { label, slots: slots[days[0]] };
    });
  return bands.some((band) => (band.label?.length ?? 0) > LABEL_LENGTH) ? null : bands;
}

export function cardBands(hours: string | null, usualHours: string | undefined): HoursBand[] | null {
  if (usualHours === undefined) return hoursBands(hours);
  return hoursBands(usualHours) && [{ label: null, slots: [] }];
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

export function isOrdinaryDay(day: string): boolean {
  const date = day.slice(5);
  if (date >= "12-28" || date <= "01-05") return false;
  return !holidayName(day) && !holidayName(addDays(day, -1));
}
