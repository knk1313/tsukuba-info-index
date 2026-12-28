import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { NearbyPlaceRow } from "@/lib/search/mappers";
import { NearbyParks } from "./NearbyParks";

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
