import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { EventRow } from "@/lib/search/mappers";
import { SEASON_THEMES, type ShownTheme } from "@/lib/seasons/themes";
import source from "./SeasonIndex.tsx?raw";
import { SeasonIndexContent } from "./SeasonIndex";

const row = (public_id: string, name: string, day: string) =>
  ({
    public_id, name, city_name: "つくば市", category_name: null, venue_name: null, is_free: null, fee_text: null, event_status: "scheduled",
    next_starts_on: day, next_ends_on: day, next_start_time: null, next_end_time: null, audiences: null, last_verified_at: null, source_names: null, total_count: 1,
  }) as EventRow;
const theme = (slug: string) => SEASON_THEMES.find((t) => t.slug === slug)!;
const shown: ShownTheme[] = [
  { theme: theme("newyear"), events: [row("a", "牛久大仏 初詣「修正会」", "2026-12-31"), row("b", "一言主神社 新年祈祷", "2027-01-01")] },
  { theme: theme("dondoyaki"), events: [row("c", "小田地区どんど焼き", "2027-01-16")] },
];
const render = (themes: ShownTheme[] = shown, day = "2026-12-28") =>
  renderToStaticMarkup(<SeasonIndexContent themes={themes} now={new Date(`${day}T12:00:00+09:00`)} />);

describe("season index", () => {
  it("opens with a link to every season thing it has, with how many there are, so nobody has to scroll to learn what is on", () => {
    const nav = render().split("</nav>").find((part) => part.includes('aria-label="季節のものから探す"'))!;
    expect([...nav.matchAll(/href="([^"]+)">([^<]+)</g)].map((m) => [m[1], m[2]])).toEqual([
      ["#newyear", "初詣と初日の出 2件"],
      ["#dondoyaki", "どんど焼き 1件"],
      ["/seasons/ume", "梅の名所 4か所"],
      ["/seasons/sakura", "桜の名所 38か所"],
    ]);
  });

  it("shows each theme as a section with its events linked to their own pages", () => {
    const markup = render();
    expect(markup).toContain('<section id="newyear"');
    expect(markup).toContain('href="/events/a"');
    expect(markup.indexOf('id="newyear"')).toBeLessThan(markup.indexOf('id="dondoyaki"'));
  });

  it("puts the flowers after the events while no flower is in season, and before them once one is", () => {
    const at = (markup: string) => [markup.indexOf('id="flowers"'), markup.indexOf('id="newyear"')];
    const [flowersInDecember, eventsInDecember] = at(render());
    expect(flowersInDecember).toBeGreaterThan(eventsInDecember);
    const [flowersInFebruary, eventsInFebruary] = at(render(shown, "2027-02-06"));
    expect(flowersInFebruary).toBeLessThan(eventsInFebruary);
  });

  it("says when each flower blooms and when its festival is, so the season is clear without opening the page", () => {
    const markup = render();
    expect(markup).toContain("<dt>咲く時期</dt><dd>2月〜3月</dd>");
    expect(markup).toContain("<dt>筑波山梅まつり</dt><dd>2027年2月6日(土)〜3月7日(日)</dd>");
  });

  it("shows no date for a festival that has not announced one, and leaves that to the page of the flower", () => {
    expect(render()).not.toContain("未発表");
  });

  it("still leads to the flowers when no event is found or the database cannot be read, so the header never leads to an empty page", () => {
    const markup = render([]);
    expect(markup).toContain('href="/seasons/ume"');
    expect(markup).not.toContain("<h2></h2>");
  });

  it("is cached and refreshed like the other public pages", () => {
    const body = source.slice(source.indexOf("export async function SeasonIndexPage"));
    expect(body.indexOf('"use cache";')).toBeLessThan(body.indexOf("new Date()"));
    expect(body).toContain("cacheLife(PUBLIC_CACHE_LIFE);");
    expect(body).toContain("cacheTag(PUBLIC_DATA_TAG);");
  });
});
