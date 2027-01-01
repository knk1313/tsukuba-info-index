import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { EventRow } from "@/lib/search/mappers";
import { SEASON_THEMES, type ShownTheme } from "@/lib/seasons/themes";
import source from "./SeasonIndex.tsx?raw";
import { SeasonIndexContent, seasonIndexMetadata } from "./SeasonIndex";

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

  it.each([
    ["2026-12-28", false],
    ["2027-01-01", false],
    ["2027-01-16", false],
    ["2027-02-01", true],
    ["2027-04-20", true],
    ["2027-04-21", false],
  ])("on %s puts the flowers before the events: %s, so the first shrine visit is not pushed down by flowers that bloom a month later", (day, first) => {
    const markup = render(shown, day);
    expect(markup.indexOf('id="flowers"') < markup.indexOf('id="newyear"')).toBe(first);
  });

  it("shows the whole year before the first section, and links in it only to the themes the page has", () => {
    const markup = render();
    expect(markup.indexOf('id="year"')).toBeLessThan(markup.indexOf('id="newyear"'));
    const year = markup.slice(markup.indexOf('id="year"'), markup.indexOf('id="newyear"'));
    expect([...year.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(["#newyear", "#dondoyaki", "/seasons/ume", "/seasons/sakura"]);
  });

  it("says when each flower blooms and when its festival is, so the season is clear without opening the page", () => {
    const markup = render();
    expect(markup).toContain("<dt>咲く時期</dt><dd>2月〜3月</dd>");
    expect(markup).toContain("<dt>祭り</dt><dd>筑波山梅まつり 2027年2月6日(土)〜3月7日(日)</dd>");
  });

  it("shows no date for a festival that has not announced one, and leaves that to the page of the flower", () => {
    expect(render()).not.toContain("未発表");
  });

  it("still leads to the flowers when no event is found so the header never leads to an empty page", () => {
    const markup = render([]);
    expect(markup).toContain('href="/seasons/ume"');
    expect([...markup.matchAll(/<h2>([^<]+)</g)].map((m) => m[1])).toEqual(["季節のカレンダー", "花の名所"]);
  });

  it("asks for up to 100 events a word, the most the search gives, since it also matches words in the summary and the names are picked only afterwards", () => {
    expect(source).toContain("const EVENTS_PER_WORD = 100;");
    expect(source).toContain("searchEvents(parseEventQuery({ q }), now, EVENTS_PER_WORD)");
  });

  it("opens with the picture of the season and puts a mark beside each heading, outside the h2 so that its words stay the same", () => {
    const markup = render();
    expect(markup.indexOf("app__look--band")).toBeLessThan(markup.indexOf("<h1"));
    expect(markup.match(/<div class="app__season-head"><svg class="app__season-mark"[^>]*>.*?<\/svg><h2>/g)).toHaveLength(3);
  });

  it("is indexed under its own address, with a description that holds in any season", () => {
    const meta = seasonIndexMetadata();
    expect(meta.alternates?.canonical).toBe("/seasons");
    expect(meta.robots).toBeUndefined();
    expect(meta.description).toContain("一年の季節の催し");
  });

  const body = (name: string) => source.slice(source.indexOf(name), source.indexOf("\n}\n", source.indexOf(name)));

  it("waits for a visit before it asks for the day, since a copy made by the build comes back whenever nobody opened the page for an hour, with events that are over and without those added since the release", () => {
    expect(body("export function SeasonIndexPage")).toMatch(/<Suspense[^]*<SeasonIndexToday \/>[^]*<\/Suspense>/);
    expect(body("async function SeasonIndexToday")).toContain("  await connection();\n  return <SeasonIndexOfDay day={tokyoToday(new Date())} />;");
  });

  it("is drawn once in five minutes for all visitors of a server, and anew when the day changes in Japan", () => {
    const code = body("async function SeasonIndexOfDay");
    expect(code.indexOf('"use cache";')).toBeLessThan(code.indexOf("new Date()"));
    expect(code).toContain("cacheLife(PUBLIC_CACHE_LIFE);");
    expect(code).toContain("cacheTag(PUBLIC_DATA_TAG);");
  });

  it("goes to the theme in the address once the themes are there, since the browser looks for it while the page still says that it is loading", () => {
    expect(body("async function SeasonIndexOfDay")).toContain("<GoToHash />");
  });
});
