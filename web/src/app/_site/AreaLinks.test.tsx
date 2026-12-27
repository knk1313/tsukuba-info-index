import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PLACE_KINDS } from "@/lib/places";
import { REGION_KINDS } from "@/lib/regions";
import { AreaLinks } from "./AreaLinks";
import placePages from "./PlacePages.tsx?raw";

const AREAS = [
  { slug: "tsukuba-station", name: "つくば駅周辺" },
  { slug: "kenkyu-gakuen", name: "研究学園" },
];

describe("the 地域 row of a place", () => {
  it("links each area to its list of the same kind of place, since the pages of areas such as つくば駅周辺 were linked from the list of regions and the sitemap only", () => {
    const markup = renderToStaticMarkup(<AreaLinks areas={AREAS} segment="spots" />);
    expect(markup).toBe('<a href="/areas/tsukuba-station/spots">つくば駅周辺</a>、<a href="/areas/kenkyu-gakuen/spots">研究学園</a>');
  });

  it("points at a list that exists and holds at least the place itself, since every kind of place has a list for each area", () => {
    const segments = REGION_KINDS.map((kind) => kind.segment as string);
    for (const { path } of Object.values(PLACE_KINDS)) expect(segments).toContain(path.slice(1));
    expect(placePages).toContain('row.term === "地域" ? (');
    expect(placePages).toContain("<AreaLinks areas={entity.areas} segment={config.path.slice(1)} />");
  });

  it("shows nothing for a place outside every area", () => {
    expect(renderToStaticMarkup(<AreaLinks areas={[]} segment="spots" />)).toBe("");
  });
});
