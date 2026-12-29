import { holidayName } from "../holidays";
import { noClosings, normalize, outsideBrackets, readClosing, type Closings } from "../open-hours";
import { splitHours } from "../place-facts";
import { addDays } from "./dates";

export interface ClosedDaysRow {
  closed_days_text: string | null;
  entities: { public_id: string };
}

const LONG_CLOSURE = /^(\d{4})年(\d{1,2})月(\d{1,2})日〜(\d{4})年(\d{1,2})月(\d{1,2})日は([^。]+)/;

const DATE = "(\\d{1,2})(?:月|/)(\\d{1,2})日?";
const DATES = `${DATE}(?:(?:〜|から)(?:翌年の?)?(?:(\\d{1,2})(?:月|/))?(\\d{1,2})日?(?:まで)?)?`;
const NOTE = "\\((?:[月火水木金土日](?:曜日?)?|ほかの休みは[^()]*)\\)";
const DATED = new RegExp(`^(?:${DATES}(?:${NOTE})?|年末・?年始\\(${DATES}\\))$`);
const WHOLE_MONTH = /^\d{1,2}月(?:の定期点検の期間)?(?:\([^()]*\))?$/;
const MAY_CHANGE_DATES = /\d(?:日|\/\d)|元日|ただし|但し|開[館園場]|営業|無休|休まず/;
const CLOSED_WORDS = /は?(?:休(?:館|園|場|業|み)?)?$/;
const NTH_IN_BRACKETS = "第\\d[日月火水木金土]曜日";
const TIDYING = /^館内整理日\(([^()]+)\)$/;
const TIDYING_IN_SOME_MONTHS = new RegExp(`^指定月の${NTH_IN_BRACKETS}$`);
const NTH_MOVED_IN_A_MONTH = /^第(\d)([日月火水木金土])曜日\((\d{1,2})月は第(\d)([日月火水木金土])曜日\)$/;
const NEXT_WEEKDAY_AFTER_HOLIDAY = "祝日の次の平日";
const WEEKDAYS = "日月火水木金土";
const LEAP_YEAR = 2028;
const DAYS_IN_YEAR = 366;

interface LongClosure {
  from: string;
  to: string;
  part: string;
  state: string;
}

interface YearlyDates {
  from: string;
  to: string;
}

function isoDay(year: string, month: string, day: string): string {
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

function closedPart(note: string): { part: string; state: string } | null {
  const match = /^(?:.*ため、?)?(?:(.+)を)?(休館|使用停止)$/.exec(note);
  if (!match) return null;
  const [, names = "", state] = match;
  if (/[（(]/.test(names)) return { part: "一部を", state };
  const [first, ...others] = names.split("、");
  return { part: first && `${first}${others.length ? "など" : ""}を`, state };
}

function longClosure(text: string): LongClosure | null {
  const match = LONG_CLOSURE.exec(text);
  const closed = match && closedPart(match[7]);
  if (!closed || !monthDay(match[2], match[3]) || !monthDay(match[5], match[6])) return null;
  return { from: isoDay(match[1], match[2], match[3]), to: isoDay(match[4], match[5], match[6]), ...closed };
}

function monthDay(month: string, day: string): string | null {
  const text = isoDay(String(LEAP_YEAR), month, day);
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text) ? text.slice(5) : null;
}

function yearlyDates(item: string): YearlyDates | null {
  const parts = DATED.exec(item)?.slice(1);
  if (!parts) return null;
  const [month, day, toMonth, toDay] = parts[0] ? parts.slice(0, 4) : parts.slice(4);
  const from = monthDay(month, day);
  const to = toDay ? monthDay(toMonth ?? month, toDay) : from;
  if (!from || !to || (toDay && !toMonth && to < from)) return null;
  return { from, to };
}

function tidyingDates(item: string): YearlyDates[] | null {
  const note = TIDYING.exec(item)?.[1];
  if (!note) return null;
  const days = outsideBrackets(note, "、,").filter((part) => !TIDYING_IN_SOME_MONTHS.test(part)).map(yearlyDates);
  return days.every((day) => day !== null) ? days : null;
}

interface ReadDays {
  dated: YearlyDates[];
  usual: Closings;
  rules: ((day: string) => boolean)[];
}

function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

function weekOf(day: string): number {
  return Math.ceil(Number(day.slice(8)) / 7);
}

function followsHoliday(day: string): boolean {
  const weekend = (date: string) => [0, 6].includes(weekdayOf(date)) && !holidayName(date);
  if (weekend(day) || holidayName(day)) return false;
  let before = addDays(day, -1);
  while (weekend(before)) before = addDays(before, -1);
  return holidayName(before) !== null;
}

function closingRule(item: string): ((day: string) => boolean) | null {
  if (item === NEXT_WEEKDAY_AFTER_HOLIDAY) return followsHoliday;
  const moved = NTH_MOVED_IN_A_MONTH.exec(item);
  if (!moved) return null;
  const [, week, name, month, movedWeek, movedName] = moved;
  return (day) => {
    const inMonth = Number(day.slice(5, 7)) === Number(month);
    return weekOf(day) === Number(inMonth ? movedWeek : week) && weekdayOf(day) === WEEKDAYS.indexOf(inMonth ? movedName : name) && !holidayName(day);
  };
}

function readDays(text: string): ReadDays | null {
  const dated: YearlyDates[] = [];
  const usual = noClosings();
  const rules: ReadDays["rules"] = [];
  for (const sentence of outsideBrackets(normalize(text), "。;\n")) {
    const items = outsideBrackets(sentence.replace(CLOSED_WORDS, ""), "、,");
    const known = items.every((item) => {
      const date = yearlyDates(item);
      const dates = date ? [date] : tidyingDates(item);
      if (dates) dated.push(...dates);
      const rule = closingRule(item);
      if (rule) rules.push(rule);
      return dates !== null || rule !== null || WHOLE_MONTH.test(item) || (!MAY_CHANGE_DATES.test(item.replace(/\([^()]*\)/g, "")) && readClosing(item, usual));
    });
    if (!known && (items.some((item) => yearlyDates(item)) || MAY_CHANGE_DATES.test(sentence))) return null;
  }
  return { dated, usual, rules };
}

function isDated(dated: readonly YearlyDates[], day: string): boolean {
  const date = day.slice(5);
  return dated.some(({ from, to }) => (from <= to ? from <= date && date <= to : from <= date || date <= to));
}

function isUsual({ weekly, nth }: Closings, day: string): boolean {
  if (holidayName(day)) return false;
  const weekday = weekdayOf(day);
  const week = weekOf(day);
  if (weekly.has(weekday)) return !weekly.get(weekday)?.includes(String(week));
  return nth.get(weekday)?.includes(week) ?? false;
}

function until(day: string, today: string): string {
  const sameDayNextYear = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
  const [year, month, date] = day.split("-").map(Number);
  return `${day < sameDayNextYear ? "" : `${year}年`}${month}月${date}日まで`;
}

function closedDaysOf(closedDays: string | null, hours: string | null): string | null {
  const { hours: open, closed } = splitHours(hours, closedDays);
  const fromHours = closed !== null && closed !== closedDays;
  return fromHours && MAY_CHANGE_DATES.test(normalize(open ?? "")) ? null : closed;
}

export function closureNow(closedDays: string | null, hours: string | null, today: string): string | null {
  const text = closedDaysOf(closedDays, hours) ?? "";
  const works = longClosure(text);
  const { dated, usual, rules } = readDays(text.replace(LONG_CLOSURE, "")) ?? { dated: [], usual: noClosings(), rules: [] };
  const isClosed = (day: string) => isUsual(usual, day) || rules.some((rule) => rule(day));
  const inWorks = (day: string) => works !== null && works.from <= day && day <= works.to;
  const wholeWorks = (day: string) => works?.part === "" && inWorks(day);
  const named = (day: string) => isDated(dated, day) || wholeWorks(day);

  let start = today;
  while (!named(start) && isClosed(start)) start = addDays(start, -1);
  if (named(start)) {
    const next = (day: string) => (works && wholeWorks(addDays(day, 1)) ? works.to : addDays(day, 1));
    let last = start;
    let lastNamed = start;
    for (let step = 0; step < DAYS_IN_YEAR && (named(next(last)) || (!wholeWorks(last) && isClosed(next(last)))); step += 1) {
      last = next(last);
      if (named(last)) lastNamed = last;
    }
    if (works && wholeWorks(lastNamed)) return lastNamed < today ? null : `${until(lastNamed, today)}${works.state}`;
    if (named(next(last))) return null;
    return `${until(last, today)}休み`;
  }

  if (!works?.part || !inWorks(today)) return null;
  const words = `${until(works.to, today)}${works.part}${works.state}`;
  return hours ? `${hours}（${words}）` : words;
}

export function withClosures<Row extends { public_id: string; hours_text: string | null }>(
  rows: readonly Row[],
  closed: readonly ClosedDaysRow[],
  today: string,
): (Row & { usual_hours_text?: string })[] {
  const closedDays = new Map(closed.map((row) => [row.entities.public_id, row.closed_days_text]));
  return rows.map((row) => {
    const notice = closureNow(closedDays.get(row.public_id) ?? null, row.hours_text, today);
    if (!notice) return row;
    const usual = row.hours_text && !notice.startsWith(row.hours_text) ? { usual_hours_text: row.hours_text } : {};
    return { ...row, hours_text: notice, ...usual };
  });
}
