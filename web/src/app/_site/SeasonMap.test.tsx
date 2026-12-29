import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SEASON_GUIDES, type BloomReport, type SeasonGuide } from "@/lib/seasons";
import css from "../site.css?raw";
import source from "./SeasonMap.tsx?raw";
import section from "./SeasonMapSection.tsx?raw";
import { FLOWER_MARKS, flowerSvg } from "@/lib/seasons/flower-marks";
import { groupPins } from "@/lib/seasons/pins";
import { PlaceCard, namesShown, pinHtml, pinLook, pinName } from "./SeasonMap";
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

  it("loads the map code and the tiles only when the map comes near the screen, so readers who stop above it pay nothing", () => {
    expect(source).toContain("new IntersectionObserver(");
    expect(source).toContain('import("leaflet")');
    expect(source).not.toMatch(/^import (?!type).*"leaflet"/m);
  });

  it("keeps its height before and after the map loads, so nothing below it jumps", () => {
    expect(css).toMatch(/\.app__season-map \{[^}]*height: \d+px;/);
  });

  it("never catches a page scroll: the wheel passes through, and one finger moves the page while two move the map", () => {
    expect(source).toContain("scrollWheelZoom: false");
    expect(source).toContain('dragging: !window.matchMedia("(any-pointer: coarse)").matches');
  });

  it("credits the tiles of the Geospatial Information Authority with the link its terms ask for, and says that the pins were added", () => {
    expect(source).toContain("https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png");
    expect(source).toContain('<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>に名所の位置を追記');
  });

  it("moves a pressed pin out from under its card, which covers the lower half of the map on a phone", () => {
    expect(source).toContain("created.panInside(");
  });

  it("writes the number of places on every flower without a name, also when it stands for one, so a bare flower is not taken for another kind of mark", () => {
    const places = mapPlaces(sakura, [], at("2026-12-28"));
    expect(pinLook([places[0]], "sakura", false, false)).toEqual({ className: "app__flower app__flower--sakura", text: "1" });
    expect(pinLook(places.slice(0, 3), "sakura", false, false)).toEqual({ className: "app__flower app__flower--sakura", text: "3" });
    expect(pinLook([places[0]], "ume", false, false).className).toBe("app__flower app__flower--ume");
  });

  it("makes the flower small and leaves the number out once the name stands under it, since the name already says that it is one place", () => {
    const places = mapPlaces(sakura, [], at("2026-12-28"));
    expect(pinLook([places[0]], "sakura", true, false)).toEqual({ className: "app__flower app__flower--sakura is-named", text: "" });
    expect(pinLook(places.slice(0, 3), "sakura", true, false)).toEqual({ className: "app__flower app__flower--sakura", text: "3" });
    const size = (rule: string) => Number(css.match(new RegExp(`\\.app__flower${rule} \\{[^}]*?width: (?:clamp\\()?(\\d+)px`))![1]);
    expect(size("\\.is-named")).toBeLessThanOrEqual(size("") * 0.7);
  });

  it("shows the names once the map is close enough to tell them apart, and from the start on a page with only a few places", () => {
    const [ume] = SEASON_GUIDES.filter((g) => g.slug === "ume");
    expect(namesShown(12, sakura.spots.length)).toBe(false);
    expect(namesShown(13, sakura.spots.length)).toBe(true);
    expect(namesShown(9, ume.spots.length)).toBe(true);
    expect(source).toContain("const named = namesShown(zoom, places.length);");
  });

  it("draws the ring of the keyboard round the small flower and not round the whole area to press, where it would cross the name", () => {
    expect(css).toMatch(/\.app__season-map \.app__season-pin:has\(\.is-named\):focus-visible \{\s*outline: none;/);
    expect(css).toMatch(/\.app__season-pin:focus-visible \.is-named \{\s*outline: 2px solid var\(--color-focus\);/);
  });

  it("keeps the area to press as large as before when the flower is small, since a finger needs more room than the eye", () => {
    expect(source).toContain("const PIN_SIZE = 36;");
    expect(source).toContain("iconSize: [PIN_SIZE, PIN_SIZE]");
  });

  it("empties the flowers without a report once some place has one, so the colour of the petals always means a state", () => {
    const places = mapPlaces(sakura, [report], at("2027-03-26"));
    const [reported, other] = [places.find((p) => p.id === "hannyain")!, places.find((p) => p.id === "hojo-oike")!];
    expect(pinLook([other], "sakura", false, true)).toEqual({ className: "app__flower app__flower--sakura is-unreported", text: "1" });
    expect(pinLook([reported], "sakura", false, true)).toEqual({ className: "app__flower app__flower--sakura is-opening", text: "1" });
    expect(pinLook([other, reported], "sakura", false, true)).toEqual({ className: "app__flower app__flower--sakura is-opening", text: "2" });
    expect(pinLook([reported], "sakura", true, true)).toEqual({ className: "app__flower app__flower--sakura is-opening is-named", text: "" });
  });

  it("puts only the name under a small flower and leaves the state to its colour, which the legend explains", () => {
    const places = mapPlaces(sakura, [report], at("2027-03-26"));
    const reported = places.find((p) => p.id === "hannyain")!;
    const label = (html: string) => html.match(/<span class="app__season-label">(.*)<\/span><\/span>$/)?.[1];
    expect(label(pinHtml([reported], true, "sakura", true))).toBe(reported.name);
    expect(label(pinHtml([reported], false, "sakura", true))).toBeUndefined();
    expect(label(pinHtml(places.slice(0, 3), true, "sakura", true))).toBeUndefined();
  });

  it("says the state in words to a screen reader and on the card of a pressed flower, since colour alone does not reach everyone", () => {
    const reported = mapPlaces(sakura, [report], at("2027-03-26")).find((p) => p.id === "hannyain")!;
    expect(pinName([reported])).toBe(`${reported.name}、3分咲き（シダレザクラ、3/25の発表）`);
    expect(renderToStaticMarkup(<PlaceCard place={reported} onClose={() => {}} />)).toContain("3分咲き（シダレザクラ、3/25の発表）");
  });

  it("uses the same small flower in the legend as beside a name on the map, with the state in words", () => {
    const markup = render("2027-03-26", [report]);
    expect(markup).toContain('class="app__flower app__flower--sakura is-opening is-named"');
    expect(markup).toContain(FLOWER_MARKS.sakura.petals);
    expect(markup).toMatch(/app__season-legend.*<\/span>咲き始め<\/li>/);
    expect(markup).not.toContain("app__flower-text");
  });

  it("clears the middle of the flower only where a number is written", () => {
    const places = mapPlaces(sakura, [], at("2026-12-28"));
    const one = pinHtml([places[0]], false, "ume", false);
    expect(one).toContain(flowerSvg("ume", true));
    expect(one).toContain('<span class="app__flower-text">1</span>');
    const named = pinHtml([places[0]], true, "ume", false);
    expect(named).toContain(flowerSvg("ume", false));
    expect(named).not.toContain("app__flower-text");
  });

  it("shows a place name as text even when it holds signs that HTML would read", () => {
    const [place] = mapPlaces(sakura, [], at("2026-12-28"));
    expect(pinHtml([{ ...place, name: "<b>A&B</b>" }], true, "sakura", false)).toContain("&#60;b&#62;A&#38;B&#60;/b&#62;");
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

  it("grows the flower with its number when the reader enlarges the text of the browser, up to a size that still leaves its neighbours visible", () => {
    expect(css).toMatch(/\.app__flower \{[^}]*width: clamp\(36px, calc\(var\(--text-xs\) \* 2\), 48px\);/);
  });

  it("tells the reader when the background, or the map itself, cannot be loaded, instead of waiting forever", () => {
    expect(source).toContain("背景の地図を読み込めませんでした");
    expect(source).toContain("start(element).catch(");
    expect(source).toContain("地図を読み込めませんでした");
  });

  it("lets the keyboard press a pin with Enter or Space, which Leaflet leaves out", () => {
    expect(source).toContain('if (event.key !== "Enter" && event.key !== " ") return;');
  });

  it("says the best stage in a group of pins in words, since its flower shows only a number and a colour", () => {
    const places = mapPlaces(sakura, [report], at("2027-03-26"));
    const group = places.filter((place) => ["hannyain", "ryugaoka-park"].includes(place.id));
    expect(pinName(group)).toBe("2か所をまとめた印、いちばん見ごろに近い所は咲き始め。押すと近づきます");
    expect(pinName(mapPlaces(sakura, [], at("2026-12-28")).slice(0, 3))).toBe("3か所をまとめた印。押すと近づきます");
  });

  it("forgets the open card and starts again when the reader leaves the page and comes back, since the page is kept while hidden", () => {
    const cleanup = source.slice(source.indexOf("return () => {\n      stopped = true;"));
    for (const reset of ["setSelectedId(null);", "setBare(false);", 'setStatus("waiting");']) expect(cleanup).toContain(reset);
  });

  it("outranks the style sheet of Leaflet, which the build puts after ours", () => {
    for (const name of ["app__season-pin", "app__season-canvas"]) expect(css).toContain(`.app__season-map .${name} {`);
  });

  it("keeps the number in front of the flower, though Leaflet lifts every drawing in the map to z-index 200", () => {
    expect(css).toMatch(/\.app__flower \.app__flower-shape svg \{[^}]*z-index: auto;/);
    expect(css).toMatch(/\.app__flower-text \{[^}]*position: relative;/);
  });

  it("sends the browser only what the card shows, not the whole guide with its sources", () => {
    expect(section).not.toContain("guide={guide}");
    expect(JSON.stringify(mapPlaces(sakura, [], at("2026-12-28"))).length).toBeLessThan(16_000);
  });
});
