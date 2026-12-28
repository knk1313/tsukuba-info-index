import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { NearbyPlaceRow } from "@/lib/search/mappers";
import type { NearbyPin } from "@/lib/parks/nearby";
import css from "./NearbyMap.css?raw";
import { nearbyPinName } from "./NearbyMap";
import source from "./NearbyMap.tsx?raw";
import { Around, NearbyParks } from "./NearbyParks";
import pages from "./PlacePages.tsx?raw";

const park: NearbyPlaceRow = {
  public_id: "a272fb76a7", kind: "spot", name: "つつじ公園", city_name: "守谷市", category_name: "公園", area_names: [],
  address: null, hours_text: null, fee_text: null, is_free: null, amenities: { playground: "yes" }, distance_m: 320,
};

describe("NearbyParks", () => {
  it("links each park with its distance, says that it is a straight line and not the way there, and credits the ministry's address points as their terms require", () => {
    const markup = renderToStaticMarkup(<NearbyParks parks={[park]} heading="会場の近くの公園" />);
    expect(markup).toContain('href="/spots/a272fb76a7"');
    expect(markup).toContain("約300m");
    expect(markup).toContain("おおよその直線距離です。");
    expect(markup).toContain("国土交通省「街区レベル位置参照情報」（2025年）を加工");
  });

  it("is left out entirely when no park is near or the location is not known", () => {
    expect(renderToStaticMarkup(<NearbyParks parks={[]} heading="近くの公園" />)).toBe("");
  });
});

describe("the map around a place", () => {
  const far = { ...park, public_id: "b", name: "中央公園", distance_m: 1240 };
  const pin = (number: number, id: string, name: string, distance: string): NearbyPin => ({
    number, distance, park: { id, name, city: null, address: null, point: { lat: 36, lng: 140 }, approximate: false, features: [] },
  });
  const pins = [pin(1, park.public_id, park.name, "約300m"), pin(2, "b", "中央公園", "約1.2km")];
  const position = { point: { lat: 36.08, lng: 140.11 }, approximate: true };
  const around = (over = {}) => renderToStaticMarkup(<Around id="x" name="図書館" position={position} parks={[park, far]} pins={pins} {...over} />);

  it("stands right above the parks, whose list carries the numbers of the pins and says all that the map says", () => {
    const markup = around();
    expect([...markup.matchAll(/<h2>([^<]+)</g)].map((m) => m[1])).toEqual(["まわりの地図", "近くの公園"]);
    expect(markup).toContain('role="region" aria-label="図書館のまわりの地図"');
    expect([...markup.matchAll(/地図の<\/span>(\d)<\/span>.*?href="\/spots\/(\w+)"/g)].map((m) => [m[1], m[2]])).toEqual([["1", "a272fb76a7"], ["2", "b"]]);
  });

  it("leaves the page of a place without a position as it was, with neither map nor numbers", () => {
    expect(around({ position: null, pins: [] })).toBe(renderToStaticMarkup(<NearbyParks parks={[park, far]} heading="近くの公園" />));
    expect(around({ position: null, pins: [], parks: [] })).toBe("");
  });

  it("shows the place alone when no park is near, since where it is helps by itself", () => {
    const markup = around({ parks: [], pins: [] });
    expect(markup).toContain("まわりの地図");
    expect(markup).not.toContain("近くの公園");
  });

  it("gives no number to a park that has no pin", () => {
    expect(around({ pins: [pins[1]] }).match(/地図の<\/span>\d/g)).toEqual(["地図の</span>2"]);
  });

  it("says that the marks are approximate, and credits the ministry's address points once: under the parks when they are listed, else under the map if its own mark was made from them", () => {
    const credits = (markup: string) => markup.match(/街区レベル位置参照情報/g)?.length ?? 0;
    expect(around()).toContain("印はおおよその位置。");
    expect(credits(around())).toBe(1);
    expect(credits(around({ parks: [], pins: [] }))).toBe(1);
    expect(credits(around({ parks: [], pins: [], position: { ...position, approximate: false } }))).toBe(0);
  });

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

  it("does not put a position worked out from an address into the structured data, which would pass it on as exact", () => {
    expect(pages).toContain("latitude: place.latitude,\n      longitude: place.longitude,");
  });
});
