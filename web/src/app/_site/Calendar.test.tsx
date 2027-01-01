import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "@/lib/calendar";
import { SITE } from "@/site";
import page from "../(site)/calendar/page.tsx?raw";
import { CalendarContent, DayStrip, calendarMetadata } from "./Calendar";
import { calendarDays } from "@/lib/calendar";

const NOW = new Date("2026-12-28T09:00:00+09:00");
const event = (public_id: string, starts_on: string, over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  public_id, name: `催し${public_id}`, city_name: "横浜市中区", category_slug: "community", is_free: null, event_status: "scheduled",
  occurrences: [{ starts_on, ends_on: starts_on, start_time: "10:00:00", end_time: "12:00:00" }], ...over,
});
const long = (public_id: string, over: Partial<CalendarEvent> = {}) =>
  event(public_id, "", { occurrences: [{ starts_on: "2027-01-05", ends_on: "2027-03-28", start_time: null, end_time: null }], ...over });
const events = [
  event("a", "2027-01-10", { is_free: true }),
  event("b", "2027-01-10", { category_slug: "kids" }),
  event("c", "2027-01-11"),
];
const render = (list = events) => renderToStaticMarkup(<CalendarContent events={list} now={NOW} />);
const table = (markup: string) => markup.slice(markup.indexOf("<table"), markup.lastIndexOf("</table>"));

describe("calendar page", () => {
  it("links each day that has events to its place on the same page, with the date and the count in the name of the link", () => {
    const tables = table(render());
    expect(tables).toMatch(/<a [^>]*href="#d-2027-01-10" aria-label="1月10日\(日\) 2件"/);
    expect(tables).toMatch(/<a [^>]*href="#d-2027-01-11" aria-label="1月11日\(月・祝\) 1件"/);
    expect(render()).toContain('id="d-2027-01-10"');
  });

  it("stays on the open page when a day is pressed, whatever its address carries (such as ?utm_source=chatgpt.com), since a reload would untick the boxes", () => {
    expect(table(render())).not.toContain('href="/calendar');
  });

  it("leads every link of the tables to a section that exists", () => {
    const markup = render();
    const targets = [...table(markup).matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    expect(targets.length).toBeGreaterThan(0);
    for (const id of targets) expect(markup).toContain(`id="${id}"`);
  });

  it("gives a day without events its number but no link and no section, so nobody taps into nothing", () => {
    const markup = render();
    expect(table(markup)).toContain(">12</span>");
    expect(markup).not.toContain("d-2027-01-12");
  });

  it("marks today for screen readers and marks holidays with 祝, not with colour alone", () => {
    const tables = table(render());
    expect(tables.match(/aria-current="date"/g)).toHaveLength(1);
    expect(tables).toMatch(/<td[^>]*aria-current="date"[^>]*>.*?>28<\/span>/);
    expect(tables).toMatch(/>11<\/span><span class="app__cal-holiday">祝<\/span>/);
  });

  it("lists each event of a day with its link, time, city and 無料 only when it is known to be free", () => {
    const markup = render();
    const day = markup.slice(markup.indexOf('id="d-2027-01-10"'), markup.indexOf('id="d-2027-01-11"'));
    expect(day).toContain('<a href="/events/a">催しa</a>');
    expect(day).toContain("10:00〜12:00");
    expect(day).toContain("横浜市中区");
    expect(day.match(/無料/g)).toHaveLength(1);
  });

  it("names the holiday in the heading of its day", () => {
    expect(render()).toContain("1月11日(月・祝) 成人の日</h2>");
  });

  it("puts long exhibitions once in a section of their own, linked from under the tables, and drops both when there is none", () => {
    const markup = render([...events, long("x")]);
    expect(markup.match(/href="\/events\/x"/g)).toHaveLength(1);
    expect(markup).toContain('href="#long"');
    expect(markup).toContain('<section id="long"');
    expect(render()).not.toContain('"#long"');
  });

  it("says so when there is nothing at all", () => {
    expect(render([])).toContain("イベントはまだありません");
  });

  it("states a rescheduled event in words", () => {
    expect(render([event("m", "2027-01-10", { event_status: "postponed" })])).toContain("日程変更");
  });
});

describe("narrowing the calendar to children's or free events", () => {
  it("marks each day and event with what it holds, so days left empty by a box disappear from the list", () => {
    const markup = render();
    expect(markup).toContain('id="d-2027-01-10" class="app__cal-section" data-views="all kids free"');
    expect(markup).toContain('id="d-2027-01-11" class="app__cal-section" data-views="all"');
  });

  it("offers a box only when some event answers to it", () => {
    expect(render()).toContain('value="kids"');
    const plain = render([event("c", "2027-01-11")]);
    expect(plain).not.toContain('value="kids"');
    expect(plain).not.toContain('value="free"');
  });

  it("says so when both boxes together leave nothing", () => {
    expect(render()).toMatch(/<p class="app__empty" data-view="kids-free">/);
  });
});

describe("two weeks on the top page", () => {
  const strip = (list = events, now = NOW) => renderToStaticMarkup(<DayStrip days={calendarDays(list, now).slice(0, 14)} />);

  it("links each day with events to that day in the calendar, and shows the others without a link", () => {
    const markup = strip();
    expect(markup.match(/<li/g)).toHaveLength(14);
    expect([...markup.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(["/calendar#d-2027-01-10"]);
  });

  it("writes the month on the first day and where the month changes, and the day alone elsewhere", () => {
    const shown = [...strip().matchAll(/app__cal-number">([^<]+)</g)].map((m) => m[1]);
    expect(shown).toEqual(["12/28", "29", "30", "31", "1/1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
  });
});

describe("calendar in search results", () => {
  it("has the months in its title under one address that stays the same, since people search for イベント with a month", async () => {
    const meta = calendarMetadata(NOW);
    expect(String(meta.title)).toContain(`${SITE.around}のイベントカレンダー 2026年12月・2027年1月`);
    expect(meta.alternates?.canonical).toBe("/calendar");
    expect(meta.robots).toBeUndefined();
    expect(meta.description).toContain("2026年12月・2027年1月");
  });

  const body = (name: string) => page.slice(page.indexOf(name), page.indexOf("\n}\n", page.indexOf(name)));

  it("waits for a visit before it asks for the day, both for the page and its title, since a copy made by the build comes back whenever nobody opened the page for an hour, with the day of the release as today", () => {
    for (const name of ["async function generateMetadata", "async function CalendarToday"]) {
      expect(body(name), name).toMatch(/await connection\(\);[^]*new Date\(\)/);
    }
  });

  it("draws the days once in five minutes for all visitors of a server, and anew when the day changes in Japan", () => {
    expect(body("async function CalendarToday")).toContain("return <CalendarOfDay day={tokyoToday(new Date())} />;");
    const code = body("async function CalendarOfDay");
    expect(code).toContain('"use cache";');
    expect(code).toContain("cacheLife(PUBLIC_CACHE_LIFE);");
    expect(code).toContain("cacheTag(PUBLIC_DATA_TAG);");
  });

  it("goes to the day in the address once the days are there, since the browser looks for it while the page still says that it is loading", () => {
    expect(body("async function CalendarOfDay")).toContain("<GoToHash />");
  });
});
