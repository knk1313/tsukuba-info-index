import { describe, expect, it } from "vitest";
import placeCard from "../components/PlaceCard.css?raw";
import css from "./NearbyMap.css?raw";
import { nearbyPinName, type NearbyPin } from "./NearbyMap";
import source from "./NearbyMap.tsx?raw";

const nearby = css;

function rule(sheet: string, selector: string): string {
  const start = sheet.indexOf(`${selector} {`);
  return start < 0 ? "" : sheet.slice(start, sheet.indexOf("}", start));
}

const pin = (number: number, id: string, name: string, distance: string): NearbyPin => ({
  number, distance, park: { id, name, city: null, point: { lat: 36, lng: 140 }, approximate: false, features: [] },
});
const pins = [pin(1, "a", "つつじ公園", "約300m"), pin(2, "b", "中央公園", "約1.2km")];

describe("the map around a place", () => {
  it("names a pin by its number, park and distance, and one that stands for several by all their numbers and what pressing it does", () => {
    expect(nearbyPinName([pins[0]])).toBe("1 つつじ公園、約300m");
    expect(nearbyPinName(pins)).toBe("1・2、公園2か所、拡大");
  });

  it("marks the place itself by another shape, read as an image and not as a button, since pressing it would lead to the page already open", () => {
    expect(css).toMatch(/\.app__nearby-here::before \{[^}]*border-radius: 50% 50% 0;/);
    expect(source).toContain("interactive: false,\n        keyboard: false,");
    expect(source).toContain('setAttribute("role", "img")');
  });

  it("keeps its height before the map is there, so nothing below moves, and is left out where scripts are off", () => {
    expect(css).toMatch(/^\.app__season-map\.app__park-map\.app__nearby-map \{\n {2}height: 320px;/);
    expect(css).toMatch(/@media \(scripting: none\) \{\s*\.app__nearby \{\s*display: none;/);
  });

  it("hides the numbers of the parks, from sight and from screen readers, and the column they stood in where scripts are off, since they point to a map that is not there", () => {
    const off = css.slice(css.lastIndexOf("@media (scripting: none)"));
    expect(off).toMatch(/\.app__nearby-list \.app__nearby-number \{\s*display: none;/);
    expect(off).toMatch(/\.app__nearby-list > li \{\s*grid-template-columns: 0 minmax\(0, 1fr\);\s*gap: 0;/);
    expect(css.indexOf(off)).toBeGreaterThan(css.lastIndexOf("  grid-template-columns: minmax(26px, max-content)"));
  });

  it("leaves the stacking of the marks to Leaflet, which sets it on each mark itself and so overrides any z-index written in the styles", () => {
    expect(css).not.toContain("z-index");
    expect(source).toContain("zIndexOffset: 1000");
  });

  it("centers the number of a nearby park on the first line of its name, below the 12px of padding, the one line of kind and distance and the 6px gap of the card", () => {
    expect(rule(nearby, ".app__nearby-list .app__nearby-number")).toContain(
      "margin-top: calc(18px + var(--text-xs) * var(--leading-normal) + (var(--text-base) * var(--leading-normal) - 1.86em) / 2);",
    );
    expect(rule(nearby, ".app__nearby-number")).toContain("height: 1.86em;");
    expect(rule(placeCard, ".bu-place--compact")).toMatch(/gap: 6px;\s*padding: 12px 0;/);
    expect(rule(placeCard, ".bu-place__top")).toContain("font-size: var(--text-xs);");
    expect(rule(placeCard, ".bu-place--compact .bu-place__title")).toContain("font-size: var(--text-base);");
  });
});
