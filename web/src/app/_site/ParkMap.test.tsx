import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NO_FILTER, toParks, type ParkFeature, type ParkRow, type PlacedPark } from "@/lib/parks/parks";
import repository from "@/lib/search/repository.ts?raw";
import seasonMap from "./SeasonMap.tsx?raw";
import css from "./ParkFinder.css?raw";
import finder from "./ParkFinder.tsx?raw";
import nearbyMap from "./NearbyMap.tsx?raw";
import source from "./ParkMap.tsx?raw";
import tileMap from "./TileMap.tsx?raw";
import region from "./RegionPages.tsx?raw";
import { ParkCount, ParkFilters, ParkFinder, ParkList, PositionNote, UnknownNote } from "./ParkFinder";
import { ParkCard, pinName } from "./ParkMap";
import { ParkMapContent, parkMapMetadata } from "./ParkMapPage";

const row = (public_id: string, name: string, over: Partial<ParkRow> = {}, matched: string | null = null): ParkRow => ({
  address: "茨城県つくば市二の宮1-1",
  location: "0101000020E610000045F5D6C056826140C009850838084240",
  is_free: null,
  place_amenities: [],
  ...over,
  entities: { public_id, name, matched, cities: { slug: "tsukuba", name: "つくば市", sort_order: 10 } },
});
const parks = toParks([
  row("p1", "二の宮公園", { is_free: true, place_amenities: [{ amenity: "playground", value: "yes" }, { amenity: "sandbox", value: "unknown" }, { amenity: "parking", value: "no" }] }, "address"),
  row("p2", "洞峰公園"),
  row("p3", "中央公園", { location: null }),
]);
const byId = (id: string) => parks.find((park) => park.id === id) as PlacedPark;
const html = renderToStaticMarkup;

describe("park map page", () => {
  it("has every park in the page itself with a link to its details, so search engines and readers without the map have the same places", () => {
    const markup = html(<ParkMapContent parks={parks} />);
    expect([...markup.matchAll(/href="\/spots\/(p\d)"/g)].map((m) => m[1]).sort()).toEqual(["p1", "p2", "p3"]);
    expect(markup).toContain("<h1 class=\"app__page-title\">つくば周辺の公園マップ</h1>");
    expect(markup).toContain("<h2>つくば市（3件）</h2>");
    expect(markup).toContain('"@type":"BreadcrumbList"');
  });

  it("is one page for search engines, whatever city its address names, with the words people add to 公園 in the title", () => {
    const meta = parkMapMetadata(110);
    expect(meta.alternates?.canonical).toBe("/spots/map");
    expect(meta.title).toBe("つくば周辺の公園マップ（遊具・砂場・駐車場） | つくばについて");
    expect(meta.description).toContain("公園110件");
    expect(meta.robots).toBeUndefined();
  });

  it("stays out of search results and says so in one line when there is no park at all", () => {
    expect(parkMapMetadata(0).robots).toEqual({ index: false, follow: true });
    const markup = html(<ParkMapContent parks={[]} />);
    expect(markup).toContain("公園はまだありません。");
    expect(markup).not.toContain("app__park-map");
  });

  it("leaves out the empty map when no park has a position, and keeps the list", () => {
    const markup = html(<ParkFinder parks={[byId("p3")]} />);
    expect(markup).not.toContain("app__park-map");
    expect(markup).toContain('href="/spots/p3"');
    expect(html(<PositionNote parks={[byId("p3")]} />)).toBe("");
  });

  it("reads only parks that are public, and only parks: museums and sights lack playgrounds and sandboxes, so the filters would hide them for no reason", () => {
    expect(repository).toContain('.in("entities.status", ["published", "stale"])\n    .eq("entities.kind", "spot")\n    .eq("entities.categories.slug", "park");');
  });

  it("is linked with the city chosen from the page of a city that has a park, and not from an area, which the map cannot choose", () => {
    expect(region).toContain('region.region_type === "city" && summary.kind.kind === "spot" && summary.categories.some((c) => c.slug === "park")');
    expect(region).toContain("href={parkMapHref(slug)}");
  });
});

describe("park filters", () => {
  const filters = (over = {}) => html(<ParkFilters parks={parks} filter={{ ...NO_FILTER, ...over }} onChange={() => {}} />);

  it("are switches that say whether they are on", () => {
    expect([...filters({ features: ["playground"] }).matchAll(/aria-pressed="(true|false)"/g)].map((m) => m[1])).toEqual(["true", "false", "false", "false"]);
  });

  it("tell before choosing a city how many parks it would leave", () => {
    expect(filters()).toContain("つくば市（3件）");
    expect(filters({ features: ["playground"] })).toContain("つくば市（1件）");
  });

  it("are hidden where scripts are off, since they do nothing there and the list is whole", () => {
    expect(css).toMatch(/@media \(scripting: none\) \{\s*\.app__park-filters \{\s*display: none;/);
  });

  it("say the number aloud when it changes, and how many of the parks have no pin, so a missing pin is not read as no park", () => {
    expect(html(<ParkCount parks={parks} />)).toBe('<p class="app__park-count" role="status">3件<span>（1件は地図に印なし）</span></p>');
    expect(html(<ParkCount parks={[byId("p2")]} />)).toContain("1件</p>");
  });

  it("say that parks whose condition is not known are left out, as the list of /spots does, so 砂場 4件 is not read as only four sandboxes", () => {
    const note = (features: ParkFeature[]) => html(<UnknownNote features={features} />);
    expect(note(["playground"])).toContain("「遊具」の情報がない公園は、結果に含めていません。");
    expect(note(["sandbox", "free"])).toContain("「砂場」「料金」の情報がない公園は、結果に含めていません。");
    expect(note([])).toBe("");
    expect(finder).toContain("<UnknownNote features={features} />");
  });

  it("do not touch the address, since the analytics would count each press as another page view", () => {
    expect(finder).not.toMatch(/replaceState|pushState|useRouter/);
  });

  it("move the map only when the city changes, so someone who has zoomed to their own streets keeps them while switching 遊具 on", () => {
    expect(finder).toContain("}, [placed, city]);");
    expect(source).toContain("}, [frame]);");
  });
});

describe("park card and list", () => {
  it("shows the city, only what the park is known to have, the details page and the way there", () => {
    const card = html(<ParkCard park={byId("p1")} onClose={() => {}} />);
    expect(card).toContain("二の宮公園<span>つくば市</span>");
    for (const known of ["遊具", "無料"]) expect(card).toContain(known);
    for (const other of ["砂場", "駐車場"]) expect(card).not.toContain(other);
    expect(card).toContain('href="/spots/p1"');
    expect(card).toMatch(/href="https:\/\/www\.google\.com\/maps[^"]*"[^>]*data-outbound="map"/);
  });

  it("says on the card that the pin was worked out from the address, and leaves the link to the map out when there is no address", () => {
    expect(html(<ParkCard park={byId("p1")} onClose={() => {}} />)).toContain("印はおおよその位置");
    expect(html(<ParkCard park={byId("p2")} onClose={() => {}} />)).not.toContain("印はおおよその位置");
    expect(html(<ParkCard park={{ ...byId("p2"), address: null }} onClose={() => {}} />)).not.toContain('data-outbound="map"');
  });

  it("credits the address points of the ministry, as their terms ask, whenever a pin was made from them", () => {
    expect(html(<PositionNote parks={parks} />)).toContain("国土交通省「街区レベル位置参照情報」（2025年）を加工して作成");
    expect(html(<PositionNote parks={[parks.find((park) => park.id === "p2")!]} />)).not.toContain("国土交通省");
  });

  it("shows nothing for a park of which nothing is known, instead of a row of 不明", () => {
    expect(html(<ParkList parks={[byId("p2")]} />)).not.toContain("app__park-features");
  });

  it("names a pin by its park, and a pin that stands for several by their number and what pressing it does", () => {
    expect(pinName([byId("p1")])).toBe("二の宮公園");
    expect(pinName([byId("p1"), byId("p2")])).toBe("公園2か所、拡大");
  });
});

describe("park map", () => {
  it("behaves like the map of the season pages: nothing loads until it is near, the page scrolls through it, and the same tiles are credited", () => {
    const shared = [
      "https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png",
      "https://maps.gsi.go.jp/development/ichiran.html",
      "new IntersectionObserver(",
      'import("leaflet")',
      "scrollWheelZoom: false",
      'dragging: !window.matchMedia("(any-pointer: coarse)").matches',
      'if (event.key !== "Enter" && event.key !== " ") return;',
      'if (event.key === "Escape") onClose();',
    ];
    for (const line of shared) {
      expect(seasonMap, line).toContain(line);
      expect(tileMap + source, line).toContain(line);
    }
    expect(source).toContain('useTileMap("公園の位置を追記", ');
    expect(tileMap).toContain("地理院タイル</a>");
  });

  it("fetches neither the script nor the style sheet of Leaflet with the page, only when the map comes near, since most readers of a place's page never reach its map", () => {
    for (const file of [source, tileMap, nearbyMap]) expect(file).not.toMatch(/^import (?!type).*"leaflet/m);
    expect(tileMap).toContain('Promise.all([import("leaflet"), import("leaflet/dist/leaflet.css")])');
  });

  it("shares one base with the map on a place's page, so tiles, credit, zoom and scrolling cannot differ between them", () => {
    for (const file of [source, nearbyMap]) {
      expect(file).toContain("useTileMap(");
      expect(file).not.toMatch(/L\.map\(|L\.tileLayer\(|IntersectionObserver/);
    }
  });

  it("never asks where the reader is, which the site forbids in its headers", () => {
    expect(source + tileMap + nearbyMap + finder).not.toContain("geolocation");
    expect(source + tileMap + nearbyMap + finder).not.toContain("locate(");
  });

  it("comes back to the same streets after a look at a park's page, but frames the city anew when another one was chosen meanwhile", () => {
    expect(source).toContain("if (left.current?.frame === latest.current.frame) map.setView(left.current.center, left.current.zoom);\n    else fit();");
  });

  it("closes the card when the filters change, since its park may no longer be among the pins", () => {
    expect(source).toContain("pressed?.among === parks");
  });
});
