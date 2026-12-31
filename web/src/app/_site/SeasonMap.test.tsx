import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SEASON_GUIDES, type BloomReport, type SeasonGuide } from "@/lib/seasons";
import source from "../../area/SeasonMap.tsx?raw";
import section from "./SeasonMapSection.tsx?raw";
import { FLOWER_MARKS } from "@/lib/seasons/flower-marks";
import { groupPins } from "@/lib/seasons/pins";
import { PlaceCard, namesShown } from "../../area/SeasonMap";
import { SeasonMapSection, mapPlaces } from "./SeasonMapSection";

const sakura = SEASON_GUIDES.find((g) => g.slug === "sakura") as SeasonGuide;
const at = (day: string) => new Date(`${day}T12:00:00+09:00`);
const report: BloomReport = {
  spot: "hannyain", date: "2027-03-25", stage: "opening", words: "3分咲き", variety: "シダレザクラ",
  source: { name: "龍ケ崎市「市内の桜 開花情報」", url: "https://www.city.ryugasaki.ibaraki.jp/kanko/" },
};
const render = (day = "2026-12-28", reports: BloomReport[] = []) => renderToStaticMarkup(<SeasonMapSection guide={sakura} reports={reports} now={at(day)} />);

describe("season map", () => {
  it("puts every place of the page on the map", () => {
    expect(mapPlaces(sakura, [], at("2026-12-28")).map((place) => place.id)).toEqual(sakura.spots.map((spot) => spot.id));
  });

  it("is called a map of the places, not a bloom map, while no official report is current, since it cannot say what is in bloom", () => {
    expect(render()).toContain("<h2>桜の名所マップ</h2>");
    expect(render("2027-04-10", [report])).toContain("<h2>桜の名所マップ</h2>");
    expect(render()).not.toContain("いまの咲き具合");
  });

  it("becomes the bloom map once a report is current, and lists each state with the day and the office that saw it", () => {
    const markup = render("2027-03-26", [report]);
    expect(markup).toContain("<h2>桜開花マップ</h2>");
    expect(markup).toContain("3分咲き（シダレザクラ）");
    expect(markup).toContain("3/25");
    expect(markup).toContain('href="https://www.city.ryugasaki.ibaraki.jp/kanko/"');
    expect(markup).toContain('href="#hannyain"');
  });

  it("says that a white flower has no report, so it is read neither as not yet in bloom nor as one of the grey flowers that are falling or over", () => {
    expect(render("2027-03-26", [report])).toContain("白い花の場所は、この7日間に咲き具合の発表がありません");
  });

  it("says that the pins are approximate, since many come from an address and not from the trees", () => {
    expect(render()).toContain("印はおおよその位置です");
  });

  it("shows on the card when to come, how to get there and what the pin stands on, without leaving the map", () => {
    const [oike] = mapPlaces(sakura, [], at("2026-12-28"));
    const card = renderToStaticMarkup(<PlaceCard place={oike} onClose={() => {}} />);
    expect(card).toContain("北条大池");
    expect(card).toContain("見ごろ 3月下旬〜4月上旬");
    expect(card).toContain('href="#hojo-oike"');
    expect(card).toMatch(/href="https:\/\/www\.google\.com\/maps[^"]*"[^>]*data-outbound="map"/);
    const street = mapPlaces(sakura, [], at("2026-12-28")).find((place) => place.id === "norin-sakura-dori")!;
    expect(renderToStaticMarkup(<PlaceCard place={street} onClose={() => {}} />)).toContain("印の位置は通りの途中");
  });

  it("gives the day of the report on the card, never the state alone", () => {
    const place = mapPlaces(sakura, [report], at("2027-03-26")).find((p) => p.id === "hannyain")!;
    expect(renderToStaticMarkup(<PlaceCard place={place} onClose={() => {}} />)).toContain("3分咲き（シダレザクラ、3/25の発表）");
  });

  it("shows the names once the map is close enough to tell them apart, and from the start on a page with only a few places", () => {
    const [ume] = SEASON_GUIDES.filter((g) => g.slug === "ume");
    expect(namesShown(12, sakura.spots.length)).toBe(false);
    expect(namesShown(13, sakura.spots.length)).toBe(true);
    expect(namesShown(9, ume.spots.length)).toBe(true);
    expect(source).toContain("const named = namesShown(zoom, places.length);");
  });

  it("uses the same small flower in the legend as beside a name on the map, with the state in words", () => {
    const markup = render("2027-03-26", [report]);
    expect(markup).toContain('class="app__flower app__flower--sakura is-opening is-named"');
    expect(markup).toContain(FLOWER_MARKS.sakura.petals);
    expect(markup).toMatch(/app__season-legend.*<\/span>咲き始め<\/li>/);
    expect(markup).not.toContain("app__flower-text");
  });

  it("draws the pins of the map with the flower of the page and the reports of its places", () => {
    expect(source).toContain("html: pinHtml(group, named, flower, someReported)");
    expect(source).toContain("const someReported = places.some((place) => place.bloom);");
    expect(section).toContain("flower={guide.slug}");
  });

  it("leaves at least 24px between the middles of two pins at every zoom, so no flower covers the number of another at the normal size of text", () => {
    const value = (name: string) => Number(source.match(new RegExp(`const ${name} = (\\d+);`))![1]);
    const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
    for (const guide of SEASON_GUIDES) {
      const places = mapPlaces(guide, [], at("2026-12-28"));
      for (let zoom = value("MIN_ZOOM"); zoom < value("MAX_ZOOM"); zoom += 1) {
        const world = 256 * 2 ** zoom;
        const placed = places.map(({ id, lat, lng }) => {
          const sin = Math.sin((lat * Math.PI) / 180);
          return { id, x: ((lng + 180) / 360) * world, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * world };
        });
        const pins = groupPins(placed, value("PIN_DISTANCE")).map((group) => ({ x: middle(group.map((p) => p.x)), y: middle(group.map((p) => p.y)), ids: group[0].id }));
        pins.forEach((a, i) =>
          pins.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y), `${zoom}：${a.ids}と${b.ids}`).toBeGreaterThanOrEqual(24)),
        );
      }
    }
  });

  it("sends the browser only what the card shows, not the whole guide with its sources", () => {
    expect(section).not.toContain("guide={guide}");
    expect(JSON.stringify(mapPlaces(sakura, [], at("2026-12-28"))).length).toBeLessThan(16_000);
  });
});
