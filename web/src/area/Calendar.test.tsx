import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import css from "./Calendar.css?raw";
import source from "./Calendar.tsx?raw";
import { Calendar, DayStrip } from "./Calendar";
import type { CalendarDay, CalendarEntry } from "./calendarDays";

const entry = (id: string, over: Partial<CalendarEntry> = {}): CalendarEntry => ({ id, name: `催し${id}`, href: `/events/${id}`, times: ["10:00〜12:00"], city: "中央", kids: false, free: false, rescheduled: false, ...over });
const day = (date: string, weekday: number, over: Partial<CalendarDay> = {}): CalendarDay => ({ date, month: Number(date.slice(5, 7)), day: Number(date.slice(8)), weekday, holiday: null, past: false, today: false, entries: [], ...over });
const days = [day("2027-01-08", 5, { today: true }), day("2027-01-10", 0, { entries: [entry("a", { free: true }), entry("b", { kids: true })] }), day("2027-01-11", 1, { holiday: "祝日", entries: [entry("c")] })];
const months = [{ id: "m-2027-01", label: "2027年1月", weeks: [[null, ...days, null, null, null]] }];
const render = () => renderToStaticMarkup(<Calendar title="カレンダー" breadcrumbs={[{ label: "ホーム", href: "/" }, { label: "カレンダー" }]} longHeading="期間の長い催し" days={days} months={months} long={[]} />);
const table = (markup: string) => markup.slice(markup.indexOf("<table"), markup.lastIndexOf("</table>"));

describe("narrowing the calendar to children's or free events", () => {
  it("renders the count of every combination and switches between them with CSS alone, so no script is sent; the cost is up to four links per day in the HTML", () => {
    expect(source).not.toContain('"use client"');
    const cell = table(render()).split("<td").find((part) => part.includes("1月10日"))!;
    expect([...cell.matchAll(/data-view="([\w-]+)"[^>]*aria-label="1月10日\(日\) (\d)件"/g)].map((m) => [m[1], m[2]])).toEqual([["all", "2"], ["kids", "1"], ["free", "1"]]);
  });

  it("shows only the count of all events until a box is ticked, and keeps that when the browser cannot switch, hiding the boxes there", () => {
    expect(css).toMatch(/\.app__cal \[data-view\]:not\(\[data-view="all"\]\) \{\s*display: none;/);
    expect(css).toMatch(/@supports not selector\(:has\(\*\)\) \{\s*\.app__cal-filter \{\s*display: none;/);
  });

  it("marks each day with what it holds, and draws nothing of the long runs when there are none", () => {
    const markup = render();
    expect(markup).toContain('id="d-2027-01-10" class="app__cal-section" data-views="all kids free"');
    expect(markup).toContain("1月11日(月・祝) 祝日</h2>");
    expect(markup).not.toContain('"#long"');
  });
});

describe("what stands out in the strip and in the tables", () => {
  const rule = (selector: string) => {
    const at = css.indexOf(`${selector} {`);
    return at < 0 ? "" : css.slice(at, css.indexOf("}", at));
  };

  it("frames the whole cell of today, from its weekday to its count, in the strip and in the tables alike, since those lines are one day, and does not fill it", () => {
    expect(renderToStaticMarkup(<DayStrip days={days} />)).toMatch(/<li class="app__cal-cell is-today" aria-current="date"/);
    expect(table(render())).toMatch(/<td class="is-today" aria-current="date"><div class="app__cal-cell">/);
    const frame = rule(".app__cal .is-today .app__cal-cell::before,\n.app__cal-strip .is-today::before");
    expect(frame).toContain("border: 2px solid var(--color-accent);");
    expect(frame).toContain("inset: 1px;");
    expect(frame).not.toContain("background");
  });

  it("leaves the words, the shade of the count and the colours of Saturdays, Sundays and holidays inside the frame as they are on every other day", () => {
    const inside = [...css.matchAll(/([^{}]*is-today[^{}]*)\{([^{}]*)\}/g)].filter(([, selector]) => !selector.includes("::")).map(([, , body]) => body).join("");
    expect(inside).not.toMatch(/color|background|font-weight/);
  });

  it("keeps the count clear of the frame by 2px on its sides and below, so the two do not run together", () => {
    expect(rule(".app__cal-cell")).toContain("padding: 4px 1px;");
    expect(rule(".is-today .app__cal-count")).toContain("max-width: min(64px, calc(100% - 8px));\n  margin-bottom: 1px;");
  });

  it("sets a date with its month, as in 12/28, smaller inside the frame below 390px, where it would touch the frame on both sides", () => {
    expect(css).toMatch(/@media \(max-width: 389\.98px\) \{\s*\.app__cal-strip \.is-today \.app__cal-number \{\s*font-size: var\(--text-xs\);/);
  });

  it("draws the frame of a hovered day only where the pointer can hover, because a phone keeps the hover of the last touch and the frame stayed after coming back to the page", () => {
    expect(css).toMatch(/@media \(hover: hover\) \{\s*\.app__cal-count:hover::after \{/);
    expect(css.slice(0, css.indexOf("@media (hover: hover)"))).not.toContain(":hover");
    expect(css.slice(css.indexOf(".app__cal-count:focus-visible {"))).not.toContain(":hover");
  });

  it("keeps the frame of the keyboard focus on every day, and on today draws it inside the frame of the day, which would hide it otherwise", () => {
    expect(css).toMatch(/\n\.app__cal-count:focus-visible::after \{\s*outline: 2px solid var\(--color-focus\);/);
    expect(rule(".is-today .app__cal-count:focus-visible::after")).toContain("outline-offset: -5px;");
  });

  it("keeps the whole cell of every day as the target of its link, today included", () => {
    expect(rule(".app__cal-count::after")).toContain("inset: 0;");
    expect(css.match(/\.is-today [^{]*::after \{[^}]*inset:/)).toBeNull();
  });
});
