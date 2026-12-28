import { tokyoToday } from "../search/dates";
import { SEASON_GUIDES, seasonPath } from ".";
import { SAKURA } from "./sakura";
import { SEASON_THEMES } from "./themes";

export interface SeasonDate {
  event: string;
  startsOn: string;
  endsOn: string;
  url: string;
  usual?: true;
}

export interface YearMark {
  left: number;
  width: number;
  state: "over" | "on" | "coming";
}

export interface YearRow {
  slug: string;
  name: string;
  href: string | null;
  when: string;
  on: boolean;
  marks: YearMark[];
}

export interface SeasonYear {
  months: number[];
  today: number;
  rows: YearRow[];
}

const day = (event: string, date: string, url: string): SeasonDate => ({ event, startsOn: date, endsOn: date, url });

export const SEASON_DATES: Readonly<Record<string, readonly SeasonDate[]>> = {
  newyear: [
    { event: "牛久大仏 修正会", startsOn: "2026-12-31", endsOn: "2027-01-03", url: "https://daibutu.net/cgi/news/index.cgi" },
    { event: "一言主神社 新年祈祷", startsOn: "2027-01-01", endsOn: "2027-01-05", url: "https://hitokoto.or.jp/newyear/" },
    { event: "板橋不動尊 お正月の護摩祈祷", startsOn: "2027-01-01", endsOn: "2027-01-07", url: "https://itabashifudoson.jp/20270101info/" },
  ],
  dezomeshiki: [
    day("つくば市消防本部 新春市長特別点検", "2027-01-06", "https://www.city.tsukuba.lg.jp/material/files/group/3/202701_01-16.pdf"),
    day("土浦市消防出初式", "2027-01-09", "https://www.city.tsuchiura.lg.jp/tsuchiurashishobohonbu/news/page016792.html"),
    day("常総市消防出初式", "2027-01-10", "https://www.city.joso.lg.jp/kurashi_gyousei/kurashi/syoubou_kyukyu/shouboudan/shouboudankatudou/page003828.html"),
  ],
  dondoyaki: [
    day("水海道山田町どんど焼き", "2027-01-09", "https://www.city.joso.lg.jp/data/doc/1797302079_doc_24_0.pdf"),
    day("小田地区どんど焼き", "2027-01-16", "https://www.city.tsukuba.lg.jp/kankobunka/event/30045.html"),
  ],
  setsubun: [
    day("大宝八幡宮 節分祭", "2026-02-03", "https://www.daiho.or.jp/news/news-i611-u1.html"),
    day("金村別雷神社節分祭", "2027-02-11", "https://tsukubabunka.main.jp/activity/a2026/16/16.html"),
  ],
  hinamatsuri: [
    { event: "ひなに魅せられて（下妻市ふるさと博物館）", startsOn: "2027-02-02", endsOn: "2027-03-07", url: "https://www.city.shimotsuma.lg.jp/cal.php?mode=detail&lc=0&category=0&year=2027&month=2&day=2" },
  ],
  koinobori: [
    { event: "高野こいのぼりまつりの掲揚", startsOn: "2026-04-11", endsOn: "2026-05-08", url: "https://www.city.moriya.ibaraki.jp/citypromotion/aboutmoriya/1007006/1007008.html" },
  ],
  natsumatsuri: [
    { event: "うしくかっぱ祭り", startsOn: "2026-07-25", endsOn: "2026-07-26", url: "https://www.city.ushiku.lg.jp/data/doc/1783559033_doc_257_0.pdf" },
    { event: "土浦キララまつり", startsOn: "2026-08-01", endsOn: "2026-08-02", url: "https://www.city.tsuchiura.lg.jp/shisei/shisei-info/page020399.html" },
    { event: "まつりつくば", startsOn: "2026-08-22", endsOn: "2026-08-23", url: "https://www.city.tsukuba.lg.jp/soshikikarasagasu/seisakuinnovationbusmartcitysenryakuka/gyomuannai/1/28850.html" },
  ],
  hanabi: [
    day("とりで利根川大花火", "2026-08-08", "https://www.city.toride.ibaraki.jp/sanshin/bunkakatsudo/kanko/oshirase/71kaihanabitaikai.html"),
    day("常総きぬ川花火大会", "2026-09-12", "https://joso-hanabi.jp/about.html"),
    day("土浦全国花火競技大会", "2026-11-07", "https://www.city.tsuchiura.lg.jp/kanko-bunka-sports/news/page023705.html"),
  ],
  koyo: [
    { event: "つくばの花木カレンダー モミジ", startsOn: "2021-11-01", endsOn: "2021-11-30", url: "https://www.city.tsukuba.lg.jp/material/files/group/110/calendar.pdf", usual: true },
  ],
  illumination: [
    { event: "ひたち野うしくウインターイルミネーション", startsOn: "2026-11-21", endsOn: "2027-02-28", url: "https://www.city.ushiku.lg.jp/data/doc/1798183150_doc_257_0.pdf" },
    { event: "水郷桜イルミネーション", startsOn: "2026-11-21", endsOn: "2027-01-11", url: "https://www.city.tsuchiura.lg.jp/kanko-bunka-sports/sangyobunkajigyodan/event-info/suigosakura-illumination/page021941.html" },
    { event: "みんなのほっと！駅前イルミネーション", startsOn: "2026-11-28", endsOn: "2027-02-26", url: "https://www.city.tsukuba.lg.jp/soshikikarasagasu/toshikeikakubutoshikeikakuka/gyomuannai/1/1019122.html" },
  ],
};

export function seasonDateYears(dates = SEASON_DATES): string {
  const years = Object.values(dates)
    .flat()
    .filter(({ usual }) => !usual)
    .flatMap(({ startsOn, endsOn }) => [yearOf(startsOn), yearOf(endsOn)]);
  const [first, last] = [Math.min(...years), Math.max(...years)];
  return first === last ? `${first}年` : `${first}〜${last}年`;
}

const MAIN_CHERRY = "ソメイヨシノ";

export function sakuraKinds(): string {
  const rows = SAKURA.tables.find((table) => table.first)?.rows ?? [];
  const main = rows.find(({ label }) => label === MAIN_CHERRY);
  return main ? `桜は${rows[0].label}から${rows[rows.length - 1].label}まで。${main.label}は${main.when}。` : "";
}

interface Span {
  from: string;
  to: string;
}

const JOINED_DAYS = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

const yearOf = (date: string) => Number(date.slice(0, 4));

function daysInMonth(date: string): number {
  return new Date(Date.UTC(yearOf(date), Number(date.slice(5, 7)), 0)).getUTCDate();
}

function moveYears(date: string, years: number): string {
  const month = `${yearOf(date) + years}${date.slice(4, 7)}`;
  return `${month}-${String(Math.min(Number(date.slice(8)), daysInMonth(`${month}-01`))).padStart(2, "0")}`;
}

function joined(spans: readonly Span[]): Span[] {
  const all: Span[] = [];
  for (const span of [...spans].sort((a, b) => a.from.localeCompare(b.from))) {
    const last = all.at(-1);
    if (last && (Date.parse(span.from) - Date.parse(last.to)) / DAY_MS <= JOINED_DAYS) last.to = span.to > last.to ? span.to : last.to;
    else all.push({ ...span });
  }
  return all;
}

function everyYear(spans: readonly Span[], year: number): Span[] {
  return joined(
    [-1, 0, 1, 2].flatMap((next) =>
      spans.map(({ from, to }) => {
        const years = year + next - yearOf(from);
        return { from: moveYears(from, years), to: moveYears(to, years) };
      }),
    ),
  );
}

const third = (date: string) => ["上旬", "中旬", "下旬"][Math.min(Math.floor((Number(date.slice(8)) - 1) / 10), 2)];
const monthThird = (date: string) => `${Number(date.slice(5, 7))}月${third(date)}`;

export function tenDays(from: string, to: string): string {
  const start = monthThird(from);
  const end = from.slice(0, 7) === to.slice(0, 7) ? third(to) : monthThird(to);
  return start.endsWith(end) ? start : `${start}〜${end}`;
}

function monthsFrom(first: string, date: string, dayPart: number): number {
  const months = (yearOf(date) - yearOf(first)) * 12 + Number(date.slice(5, 7)) - Number(first.slice(5, 7));
  return Math.min(Math.max(months + dayPart / daysInMonth(date), 0), 12);
}

const percent = (months: number) => (months / 12) * 100;

export function seasonYear(now: Date, shown: readonly string[], dates = SEASON_DATES): SeasonYear {
  const today = tokyoToday(now);
  const start = (date: string) => monthsFrom(today, date, Number(date.slice(8)) - 1);
  const end = (date: string) => monthsFrom(today, date, Number(date.slice(8)));
  const row = (slug: string, name: string, href: string | null, spans: readonly Span[], words?: string): { next: string; row: YearRow } => {
    const all = everyYear(spans, yearOf(today));
    const coming = all.filter(({ to }) => to >= today);
    const next = coming[0];
    const once = coming.filter(({ from }) => from < moveYears(next.from, 1));
    return {
      next: next.from,
      row: {
        slug,
        name,
        href,
        when: words ?? once.map(({ from, to }) => tenDays(from, to)).join("、"),
        on: next.from <= today,
        marks: all
          .filter(({ from, to }) => end(to) > start(from))
          .map(({ from, to }) => ({ left: percent(start(from)), width: percent(end(to)) - percent(start(from)), state: to < today ? "over" : from <= today ? "on" : "coming" })),
      },
    };
  };
  const year = today.slice(0, 4);
  const rows = [
    ...SEASON_THEMES.flatMap(({ slug, name }) => {
      const spans = (dates[slug] ?? []).map(({ startsOn, endsOn }) => ({ from: startsOn, to: endsOn }));
      return spans.length > 0 ? [row(slug, name, shown.includes(slug) ? `#${slug}` : null, spans)] : [];
    }),
    ...SEASON_GUIDES.map((guide) =>
      row(guide.slug, guide.flower, seasonPath(guide), [{ from: `${year}-${guide.blooms.from}`, to: `${year}-${guide.blooms.to}` }], guide.blooms.text),
    ),
  ];
  return {
    months: Array.from({ length: 12 }, (_, i) => ((Number(today.slice(5, 7)) - 1 + i) % 12) + 1),
    today: percent(start(today)),
    rows: rows.sort((a, b) => a.next.localeCompare(b.next)).map((entry) => entry.row),
  };
}
