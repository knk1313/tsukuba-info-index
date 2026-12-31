import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MapLink, mapUrl } from "./MapLink";

const search = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

describe("the map link beside an address", () => {
  it("searches for the name and the address, and adds the city only to an address without one", () => {
    expect(mapUrl({ name: "会場", address: "中央1-1", city: "北町" })).toBe(search("会場 北町中央1-1"));
    expect(mapUrl({ name: "会場", address: "東京都千代田区丸の内1-1", city: "北町" })).toBe(search("会場 東京都千代田区丸の内1-1"));
  });

  it("is not offered without an address or where the words name no single place", () => {
    for (const address of [null, "  ", "市内各所", "オンライン"]) expect(mapUrl({ name: "会場", address, city: "北町" })).toBeNull();
    expect(mapUrl({ name: null, address: "駅前広場", city: null })).toBeNull();
  });

  it("is counted apart from the official site, and carries the name of the place only where asked", () => {
    const place = { name: "公園", address: "中央1-1", city: null };
    expect(renderToStaticMarkup(<MapLink {...place} />)).toContain('target="_blank" rel="noopener" data-outbound="map"');
    expect(renderToStaticMarkup(<MapLink {...place} />)).not.toContain("公園を");
    expect(renderToStaticMarkup(<MapLink {...place} named />)).toContain("公園を</span>地図で見る");
  });
});
