import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import eventPage from "../(site)/events/[id]/page.tsx?raw";
import { MapLink, mapUrl } from "./MapLink";
import placePages from "./PlacePages.tsx?raw";

describe("the map link beside an address", () => {
  it("searches Google Maps for the name and the address together, since a park's address is often a block and its name alone may be found in another city", () => {
    expect(mapUrl({ name: "山下公園", address: "神奈川県横浜市中区山下町一丁目15番地", city: null })).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("山下公園 神奈川県横浜市中区山下町一丁目15番地")}`,
    );
  });

  it("is not offered without an address, since a name such as 「駅前」 would point somewhere wrong", () => {
    expect(mapUrl({ name: "関内駅前・馬車道駅前", address: null, city: null })).toBeNull();
    expect(mapUrl({ name: "中央公民館", address: "  ", city: null })).toBeNull();
    expect(renderToStaticMarkup(<MapLink name="中央公民館" address={null} city={null} />)).toBe("");
  });

  it("searches by the address alone when an event names no venue", () => {
    expect(mapUrl({ name: null, address: "川崎市中原区宮内4-1-1", city: null })).toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("川崎市中原区宮内4-1-1")}`);
  });

  it("adds the city when an event's address is written without one, since 「中央1-1」 stands in many cities", () => {
    expect(mapUrl({ name: "市役所", address: "中央1-1", city: "横浜市西区" })).toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("市役所 横浜市西区中央1-1")}`);
    expect(mapUrl({ name: "中央公民館", address: "川崎市中原区新丸子東3-1100-12", city: "川崎市中原区" })).toContain(encodeURIComponent("中央公民館 川崎市中原区新丸子東3-1100-12"));
  });

  it("leaves an address alone that already names a city or prefecture, since the city of an event is the one that announced it and the venue may lie in another", () => {
    for (const address of ["横浜市都筑区茅ケ崎中央32-1", "東京都千代田区丸の内1-1", "神奈川県三浦郡葉山町堀内1-1", "東京都町田市1-1"]) {
      expect(mapUrl({ name: "会場", address, city: "横浜市西区" }), address).toContain(encodeURIComponent(`会場 ${address}`));
    }
    expect(mapUrl({ name: "会場", address: "横浜市泉区中央1-1", city: "横浜市泉区" })).toContain(encodeURIComponent("会場 横浜市泉区中央1-1"));
    expect(mapUrl({ name: "会場", address: "葉山町堀内1-1", city: "葉山町" })).toContain(encodeURIComponent("会場 葉山町堀内1-1"));
    expect(mapUrl({ name: "会場", address: "中央町1-1", city: "横浜市西区" })).toContain(encodeURIComponent("会場 横浜市西区中央町1-1"));
  });

  it("is not offered where the words name no single place to go to", () => {
    for (const address of ["市内各所", "横浜市中区内の各会場", "オンライン"]) expect(mapUrl({ name: "まつり", address, city: "横浜市中区" }), address).toBeNull();
    expect(mapUrl({ name: null, address: "駅前広場", city: "横浜市中区" })).toBeNull();
  });

  it("is counted apart from the official site, so looking at a map never raises the share of visits that move on to it", () => {
    const markup = renderToStaticMarkup(<MapLink name="山下公園" address="神奈川県横浜市中区山下町" city="横浜市中区" />);
    expect(markup).toContain('target="_blank" rel="noopener" data-outbound="map"');
    expect(markup).toContain("地図で見る");
    expect(markup).toContain("（新しいタブで開きます）");
  });

  it("stands in the address row of places and the place row of events", () => {
    expect(placePages).toContain('{row.term === "住所" && <MapLink name={entity.name} address={place.address} city={entity.city?.name ?? null} />}');
    expect(eventPage).toContain('{row.term === "場所" && <MapLink name={event.venue_name} address={event.address} city={entity.city?.name ?? null} />}');
  });
});

describe("the name of the map link", () => {
  it("stays 地図で見る alone on a detail page, which has one such link, and carries the place only where asked", () => {
    const place = { name: "港の見える丘公園", address: "横浜市中区山下町2-20", city: "横浜市中区" };
    expect(renderToStaticMarkup(<MapLink {...place} />)).not.toContain("港の見える丘公園を");
    expect(renderToStaticMarkup(<MapLink {...place} named />)).toContain("港の見える丘公園を</span>地図で見る");
  });
});
