import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { flowerSvg } from "./flower-marks";
import flower from "./SeasonMap.css?raw";
import { PlaceCard, pinHtml, pinLook, pinName, type MapPlace } from "./SeasonMap";
import source from "./SeasonMap.tsx?raw";
import frame from "./TileMap.css?raw";

const css = frame + flower;
const place = (id: string, name: string, bloom: MapPlace["bloom"] = null): MapPlace => ({ id, name, city: "青市", lat: 36, lng: 140, marks: null, peak: null, directions: null, bloom });
const OPENING = { stage: "opening" as const, text: "3分咲き（3/25の発表）" };
const [first, second, third, reported] = [place("a", "北の池"), place("b", "南の川"), place("c", "東の丘"), place("d", "西の寺", OPENING)];

describe("season map", () => {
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

  it("draws the ring of the keyboard round the small flower and not round the whole area to press, where it would cross the name", () => {
    expect(css).toMatch(/\.app__season-map \.app__season-pin:has\(\.is-named\):focus-visible \{\s*outline: none;/);
    expect(css).toMatch(/\.app__season-pin:focus-visible \.is-named \{\s*outline: 2px solid var\(--color-focus\);/);
  });

  it("keeps the area to press as large as before when the flower is small, since a finger needs more room than the eye", () => {
    expect(source).toContain("const PIN_SIZE = 36;");
    expect(source).toContain("iconSize: [PIN_SIZE, PIN_SIZE]");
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

  it("keeps the number in front of the flower, though Leaflet lifts every drawing in the map to z-index 200", () => {
    expect(css).toMatch(/\.app__flower \.app__flower-shape svg \{[^}]*z-index: auto;/);
    expect(css).toMatch(/\.app__flower-text \{[^}]*position: relative;/);
  });

  it("writes the number of places on every flower without a name, also when it stands for one, so a bare flower is not taken for another kind of mark", () => {
    expect(pinLook([first], "sakura", false, false)).toEqual({ className: "app__flower app__flower--sakura", text: "1" });
    expect(pinLook([first, second, third], "sakura", false, false)).toEqual({ className: "app__flower app__flower--sakura", text: "3" });
    expect(pinLook([first], "ume", false, false).className).toBe("app__flower app__flower--ume");
  });

  it("makes the flower small and leaves the number out once the name stands under it, since the name already says that it is one place", () => {
    expect(pinLook([first], "sakura", true, false)).toEqual({ className: "app__flower app__flower--sakura is-named", text: "" });
    expect(pinLook([first, second, third], "sakura", true, false)).toEqual({ className: "app__flower app__flower--sakura", text: "3" });
    const size = (rule: string) => Number(css.match(new RegExp(`\\.app__flower${rule} \\{[^}]*?width: (?:clamp\\()?(\\d+)px`))![1]);
    expect(size("\\.is-named")).toBeLessThanOrEqual(size("") * 0.7);
  });

  it("empties the flowers without a report once some place has one, so the colour of the petals always means a state", () => {
    expect(pinLook([first], "sakura", false, true)).toEqual({ className: "app__flower app__flower--sakura is-unreported", text: "1" });
    expect(pinLook([reported], "sakura", false, true)).toEqual({ className: "app__flower app__flower--sakura is-opening", text: "1" });
    expect(pinLook([first, reported], "sakura", false, true)).toEqual({ className: "app__flower app__flower--sakura is-opening", text: "2" });
    expect(pinLook([reported], "sakura", true, true)).toEqual({ className: "app__flower app__flower--sakura is-opening is-named", text: "" });
  });

  it("puts only the name under a small flower and leaves the state to its colour, which the legend explains", () => {
    const label = (html: string) => html.match(/<span class="app__season-label">(.*)<\/span><\/span>$/)?.[1];
    expect(label(pinHtml([reported], true, "sakura", true))).toBe(reported.name);
    expect(label(pinHtml([reported], false, "sakura", true))).toBeUndefined();
    expect(label(pinHtml([first, second, third], true, "sakura", true))).toBeUndefined();
  });

  it("says the state in words to a screen reader and on the card of a pressed flower, since colour alone does not reach everyone", () => {
    expect(pinName([reported])).toBe("西の寺、3分咲き（3/25の発表）");
    expect(renderToStaticMarkup(<PlaceCard place={reported} onClose={() => {}} />)).toContain("3分咲き（3/25の発表）");
  });

  it("says the best stage in a group of pins in words, since its flower shows only a number and a colour", () => {
    expect(pinName([reported, first])).toBe("2か所をまとめた印、いちばん見ごろに近い所は咲き始め。押すと近づきます");
    expect(pinName([first, second])).toBe("2か所をまとめた印。押すと近づきます");
  });

  it("clears the middle of the flower only where a number is written", () => {
    const one = pinHtml([first], false, "ume", false);
    expect(one).toContain(flowerSvg("ume", true));
    expect(one).toContain('<span class="app__flower-text">1</span>');
    const named = pinHtml([first], true, "ume", false);
    expect(named).toContain(flowerSvg("ume", false));
    expect(named).not.toContain("app__flower-text");
  });

  it("shows a place name as text even when it holds signs that HTML would read", () => {
    expect(pinHtml([{ ...first, name: "<b>A&B</b>" }], true, "sakura", false)).toContain("&#60;b&#62;A&#38;B&#60;/b&#62;");
  });

  it("forgets the open card and starts again when the reader leaves the page and comes back, since the page is kept while hidden", () => {
    const cleanup = source.slice(source.indexOf("return () => {\n      stopped = true;"));
    for (const reset of ["setSelectedId(null);", "setBare(false);", 'setStatus("waiting");']) expect(cleanup).toContain(reset);
  });

  it("outranks the style sheet of Leaflet, which the build puts after ours", () => {
    for (const name of ["app__season-pin", "app__season-canvas"]) expect(css).toContain(`.app__season-map .${name} {`);
  });
});
