import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { EventRow } from "@/lib/search/mappers";
import region from "./RegionPages.tsx?raw";
import { VenueEvents } from "./VenueEvents";
import css from "./VenueEvents.css?raw";

const now = new Date("2026-12-28T12:00:00+09:00");
const row = (public_id: string, name: string, venue_name: string): EventRow => ({
  public_id, name, city_name: "牛久市", category_name: null, venue_name, is_free: null, fee_text: null, event_status: "scheduled",
  next_starts_on: "2027-01-10", next_ends_on: "2027-01-10", next_start_time: null, next_end_time: null, audiences: null, last_verified_at: null, source_names: null, total_count: 2,
});
const center = { name: "牛久市中央生涯学習センター", place: null, events: [row("a1", "二十歳のつどい", "文化ホール"), row("b2", "落語会", "大講座室")] };
const capio = { name: "つくばカピオ", place: { public_id: "cap", kind: "facility", name: "つくばカピオ" }, events: [row("c3", "演奏会", "ホール"), row("d4", "展示", "アリーナ")] };
const html = (venues = [center, capio]) => renderToStaticMarkup(<VenueEvents venues={venues} now={now} />);

describe("finding a city's events by venue", () => {
  it("shows one closed row for each venue with its name and the number of its events, which are the ones it opens to", () => {
    const markup = html();
    expect(markup).toContain("<h2>会場から探す</h2>");
    expect(markup).not.toMatch(/<details[^>]* open/);
    expect([...markup.matchAll(/<summary>(.*?)<\/summary>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""))).toEqual(["牛久市中央生涯学習センター（2件）", "つくばカピオ（2件）"]);
    expect([...markup.matchAll(/href="\/events\/(\w+)"/g)].map((m) => m[1])).toEqual(["a1", "b2", "c3", "d4"]);
  });

  it("draws the rows of linked and other venues alike, and leads to the page of a linked one from inside, since that page shows only the first six events", () => {
    const [first, second] = html().split("<details").slice(1);
    const summary = (part: string) => part.slice(0, part.indexOf("</summary>")).replace(/>[^<]+</g, "><");
    expect(summary(first)).toBe(summary(second));
    expect(first).not.toContain("/facilities/");
    expect(second).toContain('<a href="/facilities/cap">つくばカピオの情報</a>');
  });

  it("is left out of a city whose venues have one event each, where the list itself is as short", () => {
    expect(html([])).toBe("");
  });

  it("keeps the rows one height, with a name too long for the row cut by …", () => {
    expect(css).toContain("min-height: 44px;");
    expect(css).toMatch(/\.app__venue-name \{[^}]*text-overflow: ellipsis;[^}]*white-space: nowrap;/);
  });

  it("opens a row where it stands: an open row takes no more columns than a closed one, since moving to a line of its own would pull it away from the pointer", () => {
    expect(css).not.toContain("[open])");
    expect(css).not.toContain("grid-column");
  });

  it("stands above the first page of a city's event list only: not under a category, an area, another kind or a later page", () => {
    const events = region.slice(region.lastIndexOf('if (kind.kind === "event") {'), region.lastIndexOf("} else {"));
    expect(events).toContain('if (region.region_type === "city" && !category && page === 1) venues = await cityVenues(region, now);');
    expect(region.match(/await cityVenues\(/g)).toHaveLength(1);
    expect(region.indexOf("<VenueEvents")).toBeLessThan(region.indexOf('<div className="app__events-main">'));
  });
});
