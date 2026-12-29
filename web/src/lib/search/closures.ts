import { holidayName } from "../holidays";
import { noClosings, normalize, outsideBrackets, readClosing, sharesNth, type Closings } from "../open-hours";
import { splitHours } from "../place-facts";
import { addDays } from "./dates";

export interface ClosedDaysRow {
  closed_days_text: string | null;
  entities: { public_id: string };
}

const LONG_CLOSURE = /^(\d{4})年(\d{1,2})月(\d{1,2})日〜(\d{4})年(\d{1,2})月(\d{1,2})日は([^。]+)/;

const DATE = "(\\d{1,2})(?:月|/)(\\d{1,2})日?";
const DATES = `${DATE}(?:(?:〜|から)(?:翌年の?)?(?:(\\d{1,2})(?:月|/))?(\\d{1,2}|末)日?(?:まで)?)?`;
const NOTE = "\\((?:[月火水木金土日](?:曜日?)?|ほかの休みは[^()]*)\\)";
const DATED = new RegExp(`^(?:${DATES}(?:${NOTE})?|年末・?年始\\(${DATES}\\))$`);
const WHOLE_MONTH = /^\d{1,2}月(?:の定期点検の期間)?(?:\([^()]*\))?$/;
const MAY_CHANGE_DATES = /\d(?:日|\/\d)|元日|ただし|但し|開[館園場]|営業|無休|休まず/;
const CLOSED_WORDS = /(?:は館内整理日のため休館|は?(?:休(?:館|園|場|業|み)?)?)$/;
const CLOSED_AT_TIMES = /^その他、?臨時に休[館園]することがあります$/;
const EXCEPTION_BY_TIME = /(?:ただし|但し)、?[^。;\n/日月年祝休開営無曜]*\d(?:時|:\d{2})[^。;\n/日月年祝休開営無曜]*(?=$|[。;\n])/g;
const ENTRY = "(?:入[館園場]|電話)[^、。;；\\n]*\\d[:：時][^、。;；\\n]*";
const ENTRY_AFTER_CLOSING = new RegExp(`(休[館園])、(?=${ENTRY}(?:、${ENTRY})*(?:$|[。;；\\n]))`, "g");
const LISTED_WEEKDAYS = /[月火水木金土日]{4,}/;
const LISTED_DAYS = /^(\d{1,2}:\d{2}〜[^(。]*)\(([月火水木金土日]{4,})\)(?=$|。)/;
const NTH_IN_BRACKETS = "第\\d[日月火水木金土]曜日";
const TIDYING = /^館内整理日\(([^()]+)\)$/;
const TIDYING_IN_SOME_MONTHS = new RegExp(`^指定月の${NTH_IN_BRACKETS}$`);
const NTH_MOVED_IN_A_MONTH = /^第(\d)([日月火水木金土])曜日\((\d{1,2})月は第(\d)([日月火水木金土])曜日\)$/;
const OPEN_IN_SUMMER = /。夏休みの期間は[^()。冬年正春秋\d]*(?=\)$)/;
const SUMMER_MONTHS = ["07", "08"];
const DAYS_AHEAD = /(?<![月\d])\d+日前/g;
const WHOLLY_CLOSED = new RegExp(`(?<!\\S)・?年末・?年始(?:期間)?\\((${DATES})\\)は完全休館日(?!\\S)`, "g");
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

function lastDay(month: string): string | null {
  const first = monthDay(month, "1");
  return first && monthDay(month, String(new Date(Date.UTC(LEAP_YEAR, Number(month), 0)).getUTCDate()));
}

function yearlyDates(item: string): YearlyDates | null {
  const parts = DATED.exec(item)?.slice(1);
  if (!parts) return null;
  const [month, day, toMonth, toDay] = parts[0] ? parts.slice(0, 4) : parts.slice(4);
  const from = monthDay(month, day);
  const to = toDay === "末" ? lastDay(toMonth ?? month) : toDay ? monthDay(toMonth ?? month, toDay) : from;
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

function usualWords(item: string): string {
  const match = /^(毎週)?([月火水木金土日])曜日?(?:休[館園])?(?:\((.*)\))?$/.exec(item);
  if (!match) return item;
  const [, every = "", name, note] = match;
  const nextDay = WEEKDAYS[(WEEKDAYS.indexOf(name) + 1) % WEEKDAYS.length];
  const words = note?.replace(`${name}曜日が祝日`, "祝日").replace(`翌${nextDay}曜日`, "翌日");
  return `${every}${name}曜日${words === undefined ? "" : `(${words})`}`;
}

function closedButInSummer(item: string): ((day: string) => boolean) | null {
  const usual = noClosings();
  if (!OPEN_IN_SUMMER.test(item) || !readClosing(usualWords(item.replace(OPEN_IN_SUMMER, "")), usual)) return null;
  return (day) => !SUMMER_MONTHS.includes(day.slice(5, 7)) && isUsual(usual, day);
}

function noDays(): ReadDays {
  return { dated: [], usual: noClosings(), rules: [] };
}

function readItem(item: string, days: ReadDays): boolean {
  const date = yearlyDates(item);
  const dates = date ? [date] : tidyingDates(item);
  if (dates) days.dated.push(...dates);
  const rule = closingRule(item) ?? closedButInSummer(item);
  if (rule) days.rules.push(rule);
  if (dates || rule || WHOLE_MONTH.test(item) || CLOSED_AT_TIMES.test(item)) return true;
  if (!MAY_CHANGE_DATES.test(item.replace(/\([^()]*\)/g, "")) && readClosing(usualWords(item), days.usual)) return true;
  const parts = outsideBrackets(item.replace(/及び/g, "・"), "・");
  const readParts = (into: ReadDays) => parts.every((part) => readItem(part, into));
  return parts.length > 1 && !sharesNth(parts) && readParts(noDays()) && readParts(days);
}

function onlyMonth(items: readonly string[]): YearlyDates | null {
  const months = items.filter((item) => /^\d{1,2}月/.test(item) && !yearlyDates(item));
  const month = months.length === 1 ? /^(\d{1,2})月$/.exec(months[0])?.[1] : undefined;
  const [from, to] = month ? [monthDay(month, "1"), lastDay(month)] : [null, null];
  return from && to ? { from, to } : null;
}

function readDays(text: string): ReadDays | null {
  const days = noDays();
  const sentences = outsideBrackets(normalize(text), "。;\n");
  for (const sentence of sentences) {
    const items = outsideBrackets(sentence.replace(CLOSED_WORDS, ""), "、,");
    const known = items.every((item) => readItem(item, days));
    if (!known && (items.some((item) => yearlyDates(item)) || MAY_CHANGE_DATES.test(sentence))) return null;
    const month = known && sentences.length === 1 ? onlyMonth(items) : null;
    if (month) days.dated.push(month);
  }
  return days;
}

function closeUnlistedDays(usual: Closings, hours: string | null) {
  const text = normalize(hours ?? "");
  const [, span = "", listed = ""] = LISTED_DAYS.exec(text) ?? [];
  if (!listed) return;
  const others = span + text.replace(LISTED_DAYS, "");
  const named = (name: string) => new RegExp(`(?<![\\d平休祝])${name}(?:[曜祝・はもの]|[${WEEKDAYS}])`).test(others);
  [...WEEKDAYS].forEach((name, day) => {
    if (!listed.includes(name) && !named(name) && !usual.weekly.has(day)) usual.weekly.set(day, null);
  });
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

function whollyClosedDays(hours: string, today: string): YearlyDates[] {
  const text = normalize(hours);
  const others = text.replace(WHOLLY_CLOSED, "").replace(DAYS_AHEAD, "");
  if (MAY_CHANGE_DATES.test(others) || LISTED_WEEKDAYS.test(others)) return [];
  const dates = [...text.matchAll(WHOLLY_CLOSED)].flatMap(([, span]) => yearlyDates(span) ?? []);
  const mayCloseNext = ({ to }: YearlyDates) => {
    const next = addDays(`${Number(today.slice(0, 4)) + (to < today.slice(5) ? 1 : 0)}-${to}`, 1);
    return new RegExp(`(?<!第(?!${weekOf(next)})\\d)${WEEKDAYS[weekdayOf(next)]}曜`).test(others);
  };
  return dates.some(mayCloseNext) ? [] : dates;
}

function namedParts(text: string | null): Map<string, string> | null {
  const words = normalize(text ?? "");
  if (outsideBrackets(words, "。;\n").length !== 1) return null;
  const parts = outsideBrackets(words, "、,").map((item) => /^([^\s\d()〜:]+) (.+)$/.exec(item));
  if (parts.length < 2 || parts.some((part) => !part)) return null;
  return new Map(parts.map((part) => [part?.[1] ?? "", part?.[2] ?? ""]));
}

function closedInEveryPart(closedDays: string | null, hours: string | null): ((day: string) => boolean) | null {
  if (MAY_CHANGE_DATES.test(normalize(hours ?? ""))) return null;
  const closed = namedParts(closedDays);
  const open = namedParts(hours);
  if (!closed || !open || closed.size !== open.size || [...open.keys()].some((name) => !closed.has(name))) return null;
  const dated = [...closed.values()].map(yearlyDates);
  return (day) => dated.every((dates) => dates !== null && isDated([dates], day));
}

function until(day: string, today: string): string {
  const sameDayNextYear = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
  const [year, month, date] = day.split("-").map(Number);
  return `${day < sameDayNextYear ? "" : `${year}年`}${month}月${date}日まで`;
}

function closedDaysOf(closedDays: string | null, hours: string | null): string | null {
  const text = hours?.replace(ENTRY_AFTER_CLOSING, "$1。") ?? null;
  const { hours: open, closed } = splitHours(text, closedDays);
  const fromHours = closed !== null && closed !== closedDays;
  if (!fromHours) return closed;
  const words = text ?? "";
  const isLater = Math.max(words.lastIndexOf("ただし"), words.lastIndexOf("但し")) > words.indexOf(closed.split("\n")[0]);
  const openWords = normalize(open ?? "");
  return MAY_CHANGE_DATES.test(isLater ? openWords : openWords.replace(EXCEPTION_BY_TIME, "")) ? null : closed;
}

export function closureNow(closedDays: string | null, hours: string | null, today: string): string | null {
  const text = closedDaysOf(closedDays, hours) ?? "";
  const works = longClosure(text);
  const { dated, usual, rules } = readDays(text.replace(LONG_CLOSURE, "")) ?? noDays();
  if (!closedDays && !dated.length) dated.push(...whollyClosedDays(hours ?? "", today));
  const everyPart = closedInEveryPart(closedDays, hours);
  closeUnlistedDays(usual, hours);
  const isClosed = (day: string) => isUsual(usual, day) || rules.some((rule) => rule(day));
  const inWorks = (day: string) => works !== null && works.from <= day && day <= works.to;
  const wholeWorks = (day: string) => works?.part === "" && inWorks(day);
  const named = (day: string) => isDated(dated, day) || wholeWorks(day) || everyPart?.(day) === true;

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
