import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PlacedMapPark } from "./park";
import finder from "./ParkFinder.tsx?raw";
import nearbyMap from "./NearbyMap.tsx?raw";
import css from "./ParkMap.css?raw";
import { ParkCard, pinName } from "./ParkMap";
import source from "./ParkMap.tsx?raw";
import seasonMap from "./SeasonMap.tsx?raw";
import frame from "./TileMap.css?raw";
import { TileMap } from "./TileMap";
import tileMap from "./TileMap.tsx?raw";

const mapCss = css;

function rule(sheet: string, selector: string): string {
  const start = sheet.indexOf(`${selector} {`);
  return start < 0 ? "" : sheet.slice(start, sheet.indexOf("}", start));
}
const park: PlacedMapPark = { id: "p1", name: "中央公園", city: { name: "青市" }, point: { lat: 36, lng: 140 }, approximate: true, features: ["playground", "free"] };
const html = renderToStaticMarkup;
const card = (over: Partial<PlacedMapPark> = {}, directions: string | null = "https://www.google.com/maps/x") =>
  html(<ParkCard park={{ ...park, ...over }} href="/spots/p1" directions={directions} onClose={() => {}} />);

describe("park card on the map", () => {
  it("shows the city, only what the park is known to have, the details page and the way there", () => {
    expect(card()).toContain("中央公園<span>青市</span>");
    for (const known of ["遊具", "無料"]) expect(card()).toContain(known);
    for (const other of ["砂場", "駐車場"]) expect(card()).not.toContain(other);
    expect(card()).toContain('href="/spots/p1"');
    expect(card()).toContain('href="https://www.google.com/maps/x" target="_blank" rel="noopener" data-outbound="map"');
  });

  it("says that the pin is approximate only when it is, and leaves the link to the map out when there is no way there to give", () => {
    expect(card()).toContain("印はおおよその位置");
    expect(card({ approximate: false })).not.toContain("印はおおよその位置");
    expect(card({}, null)).not.toContain('data-outbound="map"');
  });

  it("names a pin by its park, and a pin that stands for several by their number and what pressing it does", () => {
    expect(pinName([park])).toBe("中央公園");
    expect(pinName([park, { ...park, id: "p2" }])).toBe("公園2か所、拡大");
  });

  it("lifts the city on a map card to the middle of the 16px name before it", () => {
    expect(rule(frame, ".app__season-card .app__season-name")).toContain("font-size: var(--text-base);");
    expect(rule(frame, ".app__season-name span")).toContain("vertical-align: calc(var(--glyph-middle) * (var(--text-base) - 1em));");
  });

  it("centers the 40px close button of a map card on the first line of the name, 12px below the edge of the card", () => {
    const card = rule(frame, ".app__season-card");
    expect(card).toContain("padding: 12px 48px 8px 16px;");
    expect(card).toContain("line-height: var(--leading-relaxed);");
    const close = rule(frame, ".app__season-close");
    expect(close).toContain("height: 40px;");
    expect(close).toContain("top: calc(12px + (var(--text-base) * var(--leading-relaxed) - 40px) / 2);");
  });
});

describe("park map", () => {
  it("marks the station on the map with a square and its name, not a round pin, and leaves it out of the pins that can be pressed", () => {
    expect(mapCss).toMatch(/\.app__park-station \{[^}]*border-radius: 2px;/);
    expect(source).toContain("interactive: false, keyboard: false");
  });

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

  it("says in words that the map is loading or cannot be drawn", () => {
    const state = (status: "waiting" | "failed") => html(<TileMap box={{ current: null }} status={status} bare={false} label="地図" />);
    expect(state("waiting")).toContain('<p class="app__season-wait">地図を読み込んでいます</p>');
    expect(state("failed")).toContain('<p class="app__season-wait">地図を読み込めませんでした</p>');
  });
});
