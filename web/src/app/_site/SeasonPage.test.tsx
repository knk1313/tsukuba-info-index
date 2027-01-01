import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { EventRow } from "@/lib/search/mappers";
import { SEASON_GUIDES, type SeasonGuide } from "@/lib/seasons";
import { SeasonContent } from "./SeasonPage";
import source from "./SeasonPage.tsx?raw";

const ume = SEASON_GUIDES.find((g) => g.slug === "ume") as SeasonGuide;
const render = (day: string, events: EventRow[] = [], guide = ume) =>
  renderToStaticMarkup(<SeasonContent guide={guide} events={events} now={new Date(`${day}T12:00:00+09:00`)} />);

const row: EventRow = {
  public_id: "abcdef0123", name: "第54回筑波山梅まつり", city_name: "つくば市", category_name: null, venue_name: null, is_free: null, fee_text: null,
  event_status: "scheduled", next_starts_on: "2027-02-06", next_ends_on: "2027-03-07", next_start_time: null, next_end_time: null, audiences: null,
  last_verified_at: null, source_names: null, total_count: 1,
};

describe("season page", () => {
  it("answers when and where before the list of places: the festival with its dates and a button to the organiser come first", () => {
    const markup = render("2026-12-28");
    expect(markup).toContain("<dt>日程</dt><dd>2027年2月6日(土)〜3月7日(日)</dd>");
    expect(markup.indexOf("梅の祭りの日程")).toBeLessThan(markup.indexOf("つくば市の梅の名所"));
    expect(markup).toMatch(/href="https:\/\/umematsuri\.jp\/"[^>]*data-outbound="official"/);
  });

  it("drops what held only for that year's festival, such as road closures and the cable car, once it is over", () => {
    const markup = render("2027-03-08");
    expect(markup).not.toContain("<dt>規制</dt>");
    expect(markup).not.toContain("ケーブルカー");
    expect(markup).toContain("2027年は2月6日(土)〜3月7日(日)でした");
  });

  it("keeps how to get to the plum grove, by bus and by car, after the festival, since people still come and the grove is there every year", () => {
    const grove = render("2027-03-08").split('id="tsukubasan-bairin"')[1].split("</article>")[0];
    expect(grove).toContain("<dt>駐車場</dt>");
    expect(grove).toContain("筑波山シャトルバス");
  });

  it("names the place in each map link for screen readers, since many links would otherwise read the same", () => {
    expect(render("2026-12-28")).toContain('<span class="bu-entity__sr">梅園公園を</span>地図で見る');
  });

  it("points to this year's event page when the event is in the database, and shows no empty section before that", () => {
    expect(render("2027-01-20", [row])).toContain('href="/events/abcdef0123"');
    expect(render("2027-01-20")).not.toContain("これからの梅のイベント");
  });

  it("counts the official link of each place as a move to an official site, as on the detail pages", () => {
    const markup = render("2026-12-28");
    for (const spot of ume.spots) {
      const block = markup.slice(markup.indexOf(`id="${spot.id}"`)).split("</article>")[0];
      expect(block, spot.name).toContain('data-outbound="official"');
    }
  });

  it("gives each municipality an anchor, which the region pages link to", () => {
    const markup = render("2026-12-28");
    expect(markup).toContain('<section id="tsukuba"');
    expect(markup).toContain('href="#tsukuba"');
  });

  it("shows the map at the top, but after the festival while a festival with set dates is what the page is about", () => {
    const sakura = SEASON_GUIDES.find((g) => g.slug === "sakura") as SeasonGuide;
    const spring = render("2027-01-05", [], sakura);
    expect(spring.indexOf('id="map"')).toBeLessThan(spring.indexOf("咲く順番と、見られる場所</h2>"));
    const winter = render("2026-12-28");
    expect(winter.indexOf('id="map"')).toBeGreaterThan(winter.indexOf("梅の祭りの日程</h2>"));
    expect(winter.indexOf('id="map"')).toBeLessThan(winter.indexOf("つくば市の梅の名所</h2>"));
    const after = render("2027-03-08");
    expect(after.indexOf('id="map"')).toBeLessThan(after.indexOf("梅の祭りの日程</h2>"));
  });

  it("warns that the facts may be old 90 days after they were checked, as other pages do", () => {
    expect(render("2027-03-20")).not.toContain("古い可能性あり");
    expect(render("2027-04-10")).toContain("古い可能性あり");
  });

  it("opens the cherry blossom page with the order of blooming, then the festivals, then the night spots, each linked to its place below", () => {
    const sakura = SEASON_GUIDES.find((g) => g.slug === "sakura") as SeasonGuide;
    const markup = render("2027-01-05", [], sakura);
    const order = ["咲く順番と、見られる場所</h2>", "桜の祭りの日程</h2>", "夜に桜を見られる場所</h2>", "つくば市の桜の名所</h2>"].map((text) => markup.indexOf(text));
    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(markup).toContain('href="#kijo-park"');
    expect(markup).toContain("次の日程は未発表です（2026/12/28時点）。2026年は3月20日(金)〜4月12日(日)でした");
  });

  it("stands under the page of all season things, so a reader who came for a flower can find the other events of the season", () => {
    expect(render("2026-12-28")).toMatch(/href="\/seasons"[^>]*>季節</);
  });

  it("shows no night section for a flower without any night spot", () => {
    expect(render("2026-12-28")).not.toContain("夜に梅を見られる場所");
  });

  it("says nothing about Event in its structured data, since the event page of the same festival already does", () => {
    expect(render("2026-12-28")).not.toContain('"@type":"Event"');
  });

  it("passes the reports read every day to the map, which then calls itself a bloom map", () => {
    const sakura = SEASON_GUIDES.find((g) => g.slug === "sakura") as SeasonGuide;
    const report = { spot: "hannyain", date: "2027-03-26", stage: "peak", words: "満開", source: { name: "市", url: "https://example.com/" } } as const;
    const markup = renderToStaticMarkup(<SeasonContent guide={sakura} events={[]} reports={[report]} now={new Date("2027-03-27T12:00:00+09:00")} />);
    expect(markup).toContain("桜開花マップ");
    expect(markup).toContain("いまの咲き具合");
  });
});

describe("when a season page is drawn", () => {
  const body = (name: string) => source.slice(source.indexOf(name), source.indexOf("\n}\n", source.indexOf(name)));

  it("waits for a visit before it asks for the day, both for the page and its title, since a copy made by the build comes back whenever nobody opened the page for an hour, with a festival that is over or the bloom of the day of the release", () => {
    expect(body("export function SeasonPage")).toMatch(/<Suspense[^]*<SeasonToday slug=\{slug\} \/>[^]*<\/Suspense>/);
    expect(body("async function SeasonToday")).toContain("  await connection();\n  return <SeasonOfDay slug={slug} day={tokyoToday(new Date())} />;");
    expect(body("export async function seasonMetadata")).toMatch(/await connection\(\);[^]*new Date\(\)/);
  });

  it("goes to the municipality in the address once the places are there, since region pages link to it and the browser looks for it while the page still says that it is loading", () => {
    expect(body("async function SeasonOfDay")).toContain("<GoToHash />");
  });
});
