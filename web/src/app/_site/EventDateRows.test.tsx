import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { EventRow } from "@/lib/search/mappers";
import tokens from "@/styles/tokens.css?raw";
import css from "./EventDateRows.css?raw";
import source from "./EventDateRows.tsx?raw";
import { EventDateRow, EventDateRows } from "./EventDateRows";
import regionPages from "./RegionPages.tsx?raw";

const NOW = "2026-12-28T12:00:00+09:00";
const row = (over: Partial<EventRow> = {}): EventRow => ({
  public_id: "e1",
  name: "冬の星空観察会",
  city_name: "つくば市",
  category_name: null,
  venue_name: "中央公園",
  is_free: null,
  fee_text: null,
  event_status: "scheduled",
  next_starts_on: "2027-01-09",
  next_ends_on: "2027-01-09",
  next_start_time: "10:00:00",
  next_end_time: "12:00:00",
  audiences: null,
  last_verified_at: null,
  source_names: null,
  total_count: 1,
  ...over,
});
const on = (next_starts_on: string, next_ends_on = next_starts_on, over: Partial<EventRow> = {}) => row({ next_starts_on, next_ends_on, ...over });
const html = (event: EventRow, now = NOW) => renderToStaticMarkup(<EventDateRow row={event} now={new Date(now)} />);
const leaf = (event: EventRow, now = NOW) => {
  const [, classes, body] = /<p class="(app__date-leaf[^"]*)">(.*?)<\/p>/.exec(html(event, now))!;
  return { classes, lines: [...body.matchAll(/<(?:span|time)[^>]*>([^<]+)</g)].map((m) => m[1]) };
};
const rule = (selector: string) => css.slice(css.indexOf(`${selector} {`), css.indexOf("}", css.indexOf(`${selector} {`)));

describe("the date at the left edge of an event row", () => {
  it("shows the day and its weekday, and leaves the year out since the next year of dates is meant", () => {
    expect(leaf(on("2027-01-08")).lines).toEqual(["1/8", "金"]);
  });

  it.each([
    ["2027-01-09", "土", "is-saturday"],
    ["2027-01-10", "日", "is-off"],
    ["2027-01-11", "月祝", "is-off"],
    ["2027-01-12", "火", ""],
  ])("tells %s as %s in words, and colours it as the calendar does", (day, weekday, tone) => {
    const { classes, lines } = leaf(on(day));
    expect(lines[1]).toBe(weekday);
    expect(classes).toBe(["app__date-leaf", tone].filter(Boolean).join(" "));
  });

  it.each([
    ["2027-01-07", "2027-01-17", ["1/7", "〜17"]],
    ["2027-01-30", "2027-02-02", ["1/30", "〜2/2"]],
    ["2026-12-29", "2027-01-03", ["12/29", "〜1/3"]],
    ["2027-01-08", "2028-01-20", ["1/8", "〜2028/", "1/20"]],
  ])("shows a run from %s to %s with both ends, and the month of the end only when it changes", (from, to, lines) => {
    expect(leaf(on(from, to)).lines).toEqual(lines);
  });

  it("gives a run that has started only its last day and 開催中, since the day it began no longer helps anyone choose", () => {
    expect(leaf(on("2026-12-01", "2027-02-28")).lines).toEqual(["〜2/28", "開催中"]);
    expect(leaf(on("2026-12-28", "2027-01-03")).lines).toEqual(["〜1/3", "開催中"]);
    expect(leaf(on("2026-12-01", "2026-12-28")).lines).toEqual(["〜12/28", "開催中"]);
  });

  it("starts and ends a run at midnight in Tokyo", () => {
    const run = on("2026-12-29", "2027-01-03");
    expect(leaf(run, "2026-12-28T23:59:59+09:00").lines).toEqual(["12/29", "〜1/3"]);
    expect(leaf(run, "2026-12-29T00:00:00+09:00").lines).toEqual(["〜1/3", "開催中"]);
    expect(leaf(run, "2027-01-03T23:59:59+09:00").lines).toEqual(["〜1/3", "開催中"]);
  });

  it("says 期間中 for a run of half a year or more, whose days are not known, as the card does", () => {
    expect(leaf(on("2026-10-01", "2027-03-31")).lines).toEqual(["〜3/31", "期間中"]);
  });

  it("adds the year to a day a year or more ahead, where the month and day alone would point to the wrong year", () => {
    expect(leaf(on("2027-12-27")).lines).toEqual(["12/27", "月"]);
    expect(leaf(on("2027-12-28")).lines).toEqual(["2027/", "12/28", "火"]);
    expect(leaf(on("2026-04-01", "2028-03-31")).lines).toEqual(["〜2028/", "3/31", "期間中"]);
  });

  it("never calls a cancelled or postponed run 開催中, and keeps both ends so it is clear which days are off", () => {
    for (const event_status of ["cancelled", "postponed"]) {
      expect(leaf(on("2026-12-01", "2027-01-03", { event_status })).lines).toEqual(["12/1", "〜1/3"]);
    }
  });

  it("carries the dates for machines too", () => {
    expect(html(on("2027-01-07", "2027-01-17"))).toMatch(/<time dateTime="2027-01-07">1\/7<\/time>.*<time dateTime="2027-01-17">〜17<\/time>/);
  });
});

describe("the words of an event row", () => {
  it("has the name as a heading that links to the event, then the time, the venue and the city", () => {
    const markup = html(row());
    expect(markup).toContain('<h3 class="app__date-name"><a href="/events/e1">冬の星空観察会</a></h3>');
    expect(markup).toContain('<span class="app__date-time">10:00〜12:00</span>');
    expect(markup).toContain('<span class="app__date-venue">中央公園</span><span>・つくば市</span>');
    expect(markup.indexOf("app__date-leaf")).toBeLessThan(markup.indexOf("<h3"));
  });

  it("leaves out what is not known, without a stray separator", () => {
    expect(html(row({ venue_name: null }))).toContain('<span class="app__date-place"><span>つくば市</span></span>');
    expect(html(row({ city_name: null }))).toContain('<span class="app__date-place"><span class="app__date-venue">中央公園</span></span>');
    const bare = html(row({ venue_name: null, city_name: null, next_start_time: null, next_end_time: null }));
    expect(bare).not.toContain("app__date-meta");
    expect(bare).not.toContain("・");
  });

  it("writes an unknown end and an end past midnight as the calendar does", () => {
    expect(html(row({ next_end_time: null }))).toContain(">10:00〜<");
    expect(html(row({ next_start_time: "22:00:00", next_end_time: "01:00:00" }))).toContain(">22:00〜翌01:00<");
  });

  it("shows no time for a run, whose hours can differ by day", () => {
    expect(html(on("2027-01-07", "2027-01-17"))).not.toContain("app__date-time");
  });

  it("says 無料 only when the event is known to be free", () => {
    expect(html(row({ is_free: true }))).toContain(">無料<");
    for (const is_free of [false, null]) expect(html(row({ is_free }))).not.toContain("無料");
  });

  it.each([
    ["cancelled", "bu-status--danger", "中止"],
    ["postponed", "bu-status--warning", "日程変更"],
  ])("says so in words when the event is %s, with the badge of the card", (event_status, tone, label) => {
    const markup = html(row({ event_status }));
    expect(markup).toMatch(new RegExp(`${tone}[^>]*>${label}<`));
    expect(markup.indexOf(`>${label}<`)).toBeLessThan(markup.indexOf("10:00"));
  });

  it("says when a single day is on now or over, and nothing while it is still ahead", () => {
    const today = on("2026-12-28");
    expect(html(today, "2026-12-28T09:59:59+09:00")).not.toContain("bu-status");
    expect(html(today, "2026-12-28T10:00:00+09:00")).toMatch(/bu-status--success[^>]*>開催中</);
    expect(html(today, "2026-12-28T12:00:00+09:00")).toMatch(/bu-status--muted[^>]*>終了</);
  });

  it("says 開催中 once for a run, in the date block alone", () => {
    expect(html(on("2026-12-01", "2027-02-28")).match(/開催中/g)).toHaveLength(1);
  });

  it("does not count the other dates of an event, since the search returns only its next one", () => {
    expect(source).not.toContain("ほか");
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

  it("keeps a name on one line and ends it with … when it does not fit, by style alone, so a screen reader and a search engine still get all of it", () => {
    const name = "筑波山ケーブルカー・ロープウェイ 2027年元旦 初日の出早朝運転";
    for (const part of ["display: block;", "overflow: hidden;", "text-overflow: ellipsis;", "white-space: nowrap;"]) expect(rule(".app__date-name a")).toContain(part);
    expect(css).not.toContain("line-clamp");
    expect(html(row({ name }))).toContain(`>${name}</a>`);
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

describe("where the event rows stand", () => {
  it("is a list that keeps the order of the search", () => {
    const markup = renderToStaticMarkup(
      <EventDateRows>
        {["a", "b"].map((public_id) => (
          <EventDateRow key={public_id} row={row({ public_id })} now={new Date(NOW)} />
        ))}
      </EventDateRows>,
    );
    expect(markup).toMatch(/^<ul class="app__date-rows"><li.*\/events\/a.*<li.*\/events\/b.*<\/ul>$/);
  });

  it("replaces the cards of the region top page alone, and leaves the lists by kind as they are while their effect is measured", () => {
    const summary = regionPages.slice(regionPages.indexOf("async function RegionSummary("), regionPages.indexOf("interface ListParams"));
    const list = regionPages.slice(regionPages.indexOf("async function RegionList("));
    expect(summary).toContain("<EventDateRow ");
    expect(summary).not.toContain("<EventCard");
    expect(list).toContain("<EventCard key={row.public_id} event={toEventSummary(row)} now={now.toISOString()} headingLevel={2} />");
    expect(list).not.toContain("EventDateRow");
  });

  it("needs no script in the browser", () => {
    expect(source).not.toContain("use client");
  });
});
