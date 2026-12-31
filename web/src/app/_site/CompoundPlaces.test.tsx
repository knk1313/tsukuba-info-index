import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Park } from "@/lib/parks/parks";
import type { PlaceRow } from "@/lib/search/mappers";
import { CompoundPlaces } from "./CompoundPlaces";
import pages from "./PlacePages.tsx?raw";

const court: PlaceRow = {
  public_id: "fbf64e9bd2", name: "本牧市民公園 テニスコート", city_name: "横浜市中区", category_name: "体育館・スポーツ施設", area_names: [],
  address: "神奈川県横浜市中区本牧元町1-1", hours_text: null, fee_text: null, is_free: null, amenities: null, last_verified_at: null, source_names: null, total_count: 1,
};
const park: Park = {
  id: "c56ab83f7a", name: "本牧市民公園", city: { slug: "yokohama-naka", name: "横浜市中区" }, address: "神奈川県横浜市中区本牧三之谷59", point: null, approximate: false, features: ["parking"],
};

describe("the places of the same park on a detail page", () => {
  it("stand under the name of the park as the same cards as the other places, the park first", () => {
    const markup = renderToStaticMarkup(<CompoundPlaces compound={{ name: "本牧市民公園", parks: [park], facilities: [court] }} listed={[]} />);
    expect(markup).toContain("<h2>本牧市民公園の関連ページ</h2>");
    expect([...markup.matchAll(/<h3 class="bu-place__title"><a href="([^"]+)">/g)].map((m) => m[1])).toEqual(["/spots/c56ab83f7a", "/facilities/fbf64e9bd2"]);
    expect(markup.match(/bu-place--compact/g)).toHaveLength(2);
  });

  it("leave out the park when the parks near the place already show it, so no card stands twice on a page", () => {
    const compound = { name: "本牧市民公園", parks: [park], facilities: [court] };
    const markup = renderToStaticMarkup(<CompoundPlaces compound={compound} listed={[{ public_id: park.id }]} />);
    expect(markup).not.toContain("/spots/c56ab83f7a");
    expect(markup).toContain("/facilities/fbf64e9bd2");
    expect(renderToStaticMarkup(<CompoundPlaces compound={{ ...compound, facilities: [] }} listed={[{ public_id: park.id }]} />)).toBe("");
  });

  it("are left out for a place that belongs to no park", () => {
    expect(renderToStaticMarkup(<CompoundPlaces compound={null} listed={[]} />)).toBe("");
  });

  it("come before the parks nearby and the other places of the city, which no longer repeat them", () => {
    expect(pages.indexOf("<CompoundPlaces")).toBeGreaterThan(pages.indexOf("ここで開かれるイベント"));
    expect(pages.indexOf("<CompoundPlaces")).toBeLessThan(pages.indexOf("<Around"));
    expect(pages).toContain("!inCompound.has(row.public_id)");
  });

  it("cost a read only for a place whose name tells its park, and share that read among all places of the city", () => {
    const load = pages.slice(pages.indexOf("async function loadCompound"), pages.indexOf("async function CachedPlaceDetail"));
    expect(load).toContain("if (!entity.city || !parkNameOf(entity.name)) return null;");
    expect(load).toContain('{ ...parsePlaceQuery({}), cities: [entity.city.slug], categories: ["sports"] }, RELATED_CANDIDATES');
    expect(load).toContain("listParks()");
  });
});
