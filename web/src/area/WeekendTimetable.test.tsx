import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import css from "./WeekendTimetable.css?raw";
import { WeekendTimetable, type WeekendDay } from "./WeekendTimetable";

const day = (date: string, over: Partial<WeekendDay> = {}): WeekendDay => ({ date, month: 1, day: Number(date.slice(8)), weekday: 6, holiday: null, past: false, today: false, timed: [], others: [], more: 0, longRun: false, ...over });
const render = (days: WeekendDay[]) => renderToStaticMarkup(<WeekendTimetable weekend={{ days, opened: days[0].date, axis: { from: 9, to: 18 } }} longHeading="期間の長い催し" longHref="/long" />);

describe("WeekendTimetable", () => {
  it("links an empty day that a longer run covers to the place the site names, in the words it gives", () => {
    expect(render([day("2027-01-09", { longRun: true })])).toContain('<p class="app__week-none"><a href="/long">期間の長い催し</a></p>');
  });

  it("shows both days at once where the browser cannot follow the radio buttons, and side by side on a wide screen, where nothing needs to be switched", () => {
    expect(css).toMatch(/@supports not selector\(:has\(\*\)\) \{\s*\.app__week-switch \{\s*display: none;/);
    expect(css).toMatch(/@media \(min-width: 800px\)/);
  });

  it("makes the greyed track darker than the free part of the others, so no time given does not look like a free day, and dashes its outline in forced colours, where a full grey would look like an event all day long", () => {
    expect(css).toMatch(/@media \(forced-colors: none\) \{\s*\.app__week-track\.is-timeless \{\s*border-color: var\(--timeless\);\s*background: var\(--timeless\);/);
    expect(css).toContain("--timeless: color-mix(in srgb, var(--color-text-muted) 35%, var(--color-surface));");
    expect(css).toMatch(/@media \(forced-colors: active\) \{[\s\S]*\.app__week-track\.is-timeless \{\s*outline-style: dashed;/);
  });

  it("gives every row the same height, that of a one-line name with one line and the track below, and grows all rows of a day together when a line has to wrap", () => {
    const row = css.match(/\.app__week-list li \{[^}]*\}/)?.[0];
    expect(row).toContain("min-height: calc((var(--text-sm) + var(--text-xs)) * var(--leading-normal) + 27px);");
    expect(row).toContain("padding: 8px 0;");
    expect(row).toContain("align-content: end;");
    expect(css).toMatch(/\.app__week-list \{[^}]*grid-auto-rows: 1fr;/);
  });

  it("keeps the chosen day and every mark visible in forced colours, which would otherwise wipe out their backgrounds, by painting them in the reader's own colours", () => {
    const forced = css.match(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/)?.[1] ?? "";
    expect(forced).toMatch(/\.app__week-switch label:has\(:checked\) \{\s*forced-color-adjust: none;\s*background: Highlight;\s*color: HighlightText;/);
    expect(forced).toMatch(/\.app__week-track \{\s*forced-color-adjust: none;/);
    expect(forced).toMatch(/\.app__week-bar,\s*\.is-early::before,\s*\.is-late::after \{\s*background: CanvasText;/);
    expect(forced).toMatch(/\.app__week-open \{\s*background: linear-gradient\(to right, CanvasText, transparent\);/);
    expect(forced).not.toContain("var(");
  });

  it("keeps each day button at least 44px high and shows hover colours only with a real pointer, since a phone keeps them after a tap", () => {
    expect(css).toMatch(/\.app__week-switch label\s*\{[^}]*min-height: 44px/);
    expect(css.replace(/@media \(hover: hover\) \{[\s\S]*?\n\}/g, "")).not.toContain(":hover");
  });
});
