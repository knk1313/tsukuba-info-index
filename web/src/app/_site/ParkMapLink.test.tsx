import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ParkMapLink } from "./ParkMapLink";
import css from "./ParkMapLink.css?raw";
import site from "../site.css?raw";
import places from "./PlacePages.tsx?raw";

const html = renderToStaticMarkup;

describe("the way from the list of parks to the park map", () => {
  it("is one link whose only text is 公園マップ, with the drawn map hidden from screen readers", () => {
    const markup = html(<ParkMapLink cities={[]} />);
    expect(markup.match(/<a /g)).toHaveLength(1);
    expect(markup).toContain('href="/spots/map"');
    expect(markup.replace(/<[^>]+>/g, "")).toBe("公園マップ");
    for (const svg of markup.match(/<svg[^>]*>/g) ?? []) expect(svg).toContain('aria-hidden="true"');
  });

  it("opens the map on the city the list is narrowed to, and on every city when the list has none or several, since the map takes only one", () => {
    expect(html(<ParkMapLink cities={["moriya"]} />)).toContain('href="/spots/map?city=moriya"');
    expect(html(<ParkMapLink cities={["moriya", "tsukuba"]} />)).toContain('href="/spots/map"');
  });

  it("is at least 44px tall", () => {
    expect(Number(css.match(/\.app__park-entry \{[^}]*min-height: (\d+)px/)?.[1])).toBeGreaterThanOrEqual(44);
  });

  it("has a class of its own, apart from the 地図で見る link of an address, so neither takes the other's look", () => {
    expect(site).not.toContain(".app__park-entry");
    expect(css).not.toMatch(/\.app__map-link\b/);
  });

  it("stands under the heading of the spots only, and is there before the search conditions are read, so the list does not move down", () => {
    expect(places).toContain('{config.kind === "spot" && <ParkMapLink cities={cities} />}');
    expect(places.match(/<PlaceListTop /g)).toHaveLength(2);
    expect(places).toContain("<Suspense fallback={<PlaceListTop config={config} heading={`${config.label}を探す`} cities={[]} />}>");
  });
});
