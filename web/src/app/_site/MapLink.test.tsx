import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import eventPage from "../(site)/events/[id]/page.tsx?raw";
import { MapLink, mapUrl } from "./MapLink";
import placePages from "./PlacePages.tsx?raw";

describe("the map link beside an address", () => {
  it("searches Google Maps for the name and the address together, since a park's address is often a block and its name alone may be found in another city", () => {
    expect(mapUrl({ name: "二の宮公園", address: "茨城県つくば市二の宮一丁目15番地", city: null })).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("二の宮公園 茨城県つくば市二の宮一丁目15番地")}`,
    );
  });

  it("is not offered without an address, since a name such as 「駅前」 would point somewhere wrong", () => {
    expect(mapUrl({ name: "研究学園駅前・みどりの駅前", address: null, city: null })).toBeNull();
    expect(mapUrl({ name: "中央公民館", address: "  ", city: null })).toBeNull();
    expect(renderToStaticMarkup(<MapLink name="中央公民館" address={null} city={null} />)).toBe("");
  });

  it("searches by the address alone when an event names no venue", () => {
    expect(mapUrl({ name: null, address: "守谷市野木崎4700番地", city: null })).toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("守谷市野木崎4700番地")}`);
  });

  it("adds the city when an event's address is written without one, since 「中央1-1」 stands in many cities", () => {
    expect(mapUrl({ name: "市役所", address: "中央1-1", city: "牛久市" })).toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("市役所 牛久市中央1-1")}`);
    expect(mapUrl({ name: "中央公民館", address: "守谷市百合ケ丘2-2540-1", city: "守谷市" })).toContain(encodeURIComponent("中央公民館 守谷市百合ケ丘2-2540-1"));
  });

  it("leaves an address alone that already names a city or prefecture, since the city of an event is the one that announced it and the venue may lie in another", () => {
    for (const address of ["土浦市大和町9-1", "東京都千代田区丸の内1-1", "茨城県稲敷郡阿見町中央1-1", "千葉県柏市1-1"]) {
      expect(mapUrl({ name: "会場", address, city: "牛久市" }), address).toContain(encodeURIComponent(`会場 ${address}`));
    }
    expect(mapUrl({ name: "会場", address: "阿見町中央1-1", city: "阿見町" })).toContain(encodeURIComponent("会場 阿見町中央1-1"));
    expect(mapUrl({ name: "会場", address: "中央町1-1", city: "牛久市" })).toContain(encodeURIComponent("会場 牛久市中央町1-1"));
  });

  it("is not offered where the words name no single place to go to", () => {
    for (const address of ["市内各所", "つくば市内の各会場", "オンライン"]) expect(mapUrl({ name: "まつり", address, city: "つくば市" }), address).toBeNull();
    expect(mapUrl({ name: null, address: "駅前広場", city: "つくば市" })).toBeNull();
  });

  it("is counted apart from the official site, so looking at a map never raises the share of visits that move on to it", () => {
    const markup = renderToStaticMarkup(<MapLink name="二の宮公園" address="茨城県つくば市二の宮" city="つくば市" />);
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
    const place = { name: "洞峰公園", address: "つくば市二の宮2-20", city: "つくば市" };
    expect(renderToStaticMarkup(<MapLink {...place} />)).not.toContain("洞峰公園を");
    expect(renderToStaticMarkup(<MapLink {...place} named />)).toContain("洞峰公園を</span>地図で見る");
  });
});
