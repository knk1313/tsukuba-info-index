import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import tokens from "../styles/tokens.css?raw";
import css from "./EventDateRows.css?raw";
import source from "./EventDateRows.tsx?raw";
import { EventDateRow, EventDateRows, type DateRow } from "./EventDateRows";

const row = (over: Partial<DateRow> = {}): DateRow => ({ href: "/events/e1", name: "観察会", from: "2027-01-09", to: "2027-01-09", weekday: 6, holiday: false, yearFrom: "2027-12-28", running: null, badge: null, time: null, venue: null, city: null, free: false, ...over });
const html = (over?: Partial<DateRow>) => renderToStaticMarkup(<EventDateRow row={row(over)} />);
const rule = (selector: string) => css.slice(css.indexOf(`${selector} {`), css.indexOf("}", css.indexOf(`${selector} {`)));

describe("an event row", () => {
  it("draws no line below the name when there is nothing to say", () => {
    expect(html()).not.toContain("app__date-meta");
  });

  it("writes the year only for a date from the one the site names", () => {
    expect(html({ from: "2027-12-27", to: "2027-12-27" })).not.toContain("2027/");
    expect(html({ from: "2027-12-28", to: "2027-12-28" })).toContain('<span class="app__date-small">2027/</span>');
  });

  it("stands in a list that keeps the order it is given", () => {
    const markup = renderToStaticMarkup(
      <EventDateRows>
        {["a", "b"].map((id) => (
          <EventDateRow key={id} row={row({ href: `/events/${id}` })} />
        ))}
      </EventDateRows>,
    );
    expect(markup).toMatch(/^<ul class="app__date-rows"><li.*\/events\/a.*<li.*\/events\/b.*<\/ul>$/);
  });

  it("does not count the other dates of an event, since the search returns only its next one", () => {
    expect(source).not.toContain("ほか");
  });

  it("needs no script in the browser", () => {
    expect(source).not.toContain("use client");
  });
});

describe("the look of the event rows", () => {
  it("makes the whole row lead to the event, with the ring drawn around the row", () => {
    expect(rule(".app__date-row")).toContain("position: relative;");
    expect(rule(".app__date-name a::after")).toMatch(/position: absolute;\s*inset: 0;/);
    expect(rule(".app__date-name a:focus-visible::after")).toContain("outline: 2px solid var(--color-focus);");
  });

  it("sets the date apart by a filled block instead of a border, as wide in every row so the names line up", () => {
    expect(rule(".app__date-leaf")).toContain("background: var(--color-accent-soft);");
    expect(rule(".app__date-row")).toContain("grid-template-columns: 3.5rem minmax(0, 1fr);");
    expect(css).not.toContain("border:");
    expect(css).not.toContain("border-bottom:");
  });

  it("gives every row the same height, that of the date block, which is taller than a one-line name with one line below", () => {
    expect(rule(".app__date-leaf")).toContain("min-height: 3.25rem;");
    expect(rule(".app__date-row")).toContain("padding: 6px 0;");
    expect(rule(".app__date-row")).not.toContain("min-height:");
    expect(rule(".app__date-meta")).toContain("line-height: var(--leading-normal);");
    expect(rule(".app__date-place")).toContain("flex: 1 1 8em;");
    expect(rule(".app__date-free")).toContain("line-height: var(--leading-normal);");
  });

  it("grows all rows of a list together when the line below a name has to wrap, as a badge with a time and a venue does on a narrow phone, instead of leaving one row taller", () => {
    expect(rule(".app__date-rows")).toContain("grid-auto-rows: 1fr;");
    expect(rule(".app__date-row")).not.toMatch(/\n  height:/);
  });

  it("sets the date and the words on the same middle line, however many lines the words take", () => {
    expect(rule(".app__date-row")).toContain("align-items: center;");
    expect(rule(".app__date-row")).toContain("align-content: center;");
    expect(rule(".app__date-leaf")).not.toContain("align-self:");
  });

  it("cuts a venue at one line too, never the time or the city", () => {
    expect(rule(".app__date-venue")).toContain("text-overflow: ellipsis;");
    expect(rule(".app__date-place > :last-child:not(.app__date-venue)")).toContain("flex: none;");
  });

  it("keeps the coloured dates readable on the block, at 4.5 to 1 or more, in both themes, though the red of the dark theme is too dark for this ground as it is", () => {
    const DARK = ':root[data-theme="dark"]';
    const block = (sheet: string, selector: string) => {
      const from = sheet.indexOf(`\n${selector} {`);
      return from < 0 ? "" : sheet.slice(from, sheet.indexOf("\n}", from));
    };
    const luminance = (color: number[]) => {
      const [r, g, b] = color.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const theme of [":root", DARK]) {
      const token = (name: string) => new RegExp(`--color-${name}: #(..)(..)(..);`).exec(block(`\n${tokens}`, theme))!.slice(1).map((part) => parseInt(part, 16) / 255);
      const ink = (selector: string) => {
        const declared = (theme === DARK && block(css, `${DARK} ${selector}`)) || block(css, selector);
        const value = /\n  color: ([^;]+);/.exec(declared)?.[1] ?? "var(--color-text)";
        const [name, other] = [...value.matchAll(/var\(--color-([a-z-]+)\)/g)].map((m) => token(m[1]));
        const share = Number(/(\d+)%/.exec(value)?.[1] ?? 100) / 100;
        return other ? name.map((c, i) => c * share + other[i] * (1 - share)) : name;
      };
      for (const selector of [".app__date-leaf", ".app__date-leaf.is-off", ".app__date-leaf.is-saturday"]) {
        const [dark, light] = [luminance(ink(selector)), luminance(token("accent-soft"))].sort((a, b) => a - b);
        expect((light + 0.05) / (dark + 0.05), `${theme} ${selector}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
