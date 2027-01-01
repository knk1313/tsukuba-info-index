import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NO_FILTER, toParks, type ParkFeature, type ParkRow, type PlacedPark } from "@/lib/parks/parks";
import { STATIONS } from "@/lib/parks/stations";
import repository from "@/lib/search/repository.ts?raw";
import finder from "./ParkFinder.tsx?raw";
import source from "../../area/ParkMap.tsx?raw";
import region from "./RegionPages.tsx?raw";
import mapRoute from "../(site)/spots/map/page.tsx?raw";
import parkMapPage from "./ParkMapPage.tsx?raw";
import { NearestParks, ParkCount, ParkFilters, ParkFinder, ParkList, PositionNote, StationSelect, UnknownNote } from "./ParkFinder";
import { pinName } from "../../area/ParkMap";
import { ParkCard } from "./ParkMap";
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
    expect(region).toContain("href: parkMapHref(slug),");
  });
});

describe("play equipment and sandboxes of つくば市 on the map", () => {
  const checked = (id: string, name: string) => html(<ParkMapContent parks={toParks([row(id, name)])} />);

  it("are in the list from the first view, though the database has none", () => {
    const markup = checked("c56ab83f7a", "さくら運動公園");
    expect(markup).toMatch(/<a href="\/spots\/c56ab83f7a">さくら運動公園<\/a><ul class="app__park-features".*遊具.*砂場/);
  });

  it("are credited with the year of both sources, a link to each and to the licence, and that they were modified, as CC BY 4.0 asks", () => {
    const markup = checked("c56ab83f7a", "さくら運動公園");
    expect(markup.replace(/<[^>]+>/g, "")).toContain(
      "つくば市の遊具と砂場は、市の「公園施設長寿命化計画」（2025年）と「遊具のある公園一覧」（2018年時点）などから作成（CC BY 4.0を加工）。",
    );
    for (const url of ["https://www.city.tsukuba.lg.jp/kankobunka/kouen/1001696.html", "https://www.city.tsukuba.lg.jp/kosodatenavi/1005668/1004978.html", "https://creativecommons.org/licenses/by/4.0/deed.ja"]) {
      expect(markup).toContain(`href="${url}" target="_blank" rel="noopener"`);
    }
  });

  it("have no credit where no park on the page comes from those sources", () => {
    expect(checked("p1", "二の宮公園")).not.toContain("長寿命化計画");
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

  it("move the map only when the city or the station changes, so someone who has zoomed to their own streets keeps them while switching 遊具 on", () => {
    expect(finder).toContain("}, [placed, city, station]);");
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

describe("parks by distance from a station", () => {
  const [tsukuba, kenkyu] = STATIONS;
  const many = (count: number) => toParks(Array.from({ length: count }, (_, i) => row(`n${String(i).padStart(2, "0")}`, `公園${String(i).padStart(2, "0")}`)));
  const nearest = (own = parks) => html(<NearestParks parks={own} station={tsukuba} />);

  it("starts by city as before, with the stations beside the city menu in the same kind of menu", () => {
    const markup = html(<StationSelect stations={[tsukuba, kenkyu]} station={null} onChange={() => {}} />);
    expect(markup).toContain('<option value="" selected="">市町村ごと</option>');
    expect([...markup.matchAll(/<option[^>]*>([^<]+駅から近い順)</g)].map((m) => m[1])).toEqual(["つくば駅から近い順", "研究学園駅から近い順"]);
    expect(markup).toContain("app__park-select");
  });

  it("offers no menu of one choice when no station has parks around it, and the first view has neither distances nor the credit for stations", () => {
    expect(html(<StationSelect stations={[]} station={null} onChange={() => {}} />)).toBe("");
    const markup = html(<ParkFinder parks={many(3)} />);
    for (const word of ["直線で", "位置の情報なし", "鉄道データ"]) expect(markup).not.toContain(word);
  });

  it("is one list across the cities, each park with its straight distance, said to be one, in steps of 100m since the pins are only near the parks", () => {
    const markup = nearest();
    expect(markup).toContain("<h2>つくば駅から近い順（2件）</h2>");
    expect(markup).toMatch(/<ol[^>]*><li><a href="\/spots\/p\d">[^<]+<\/a><div class="app__park-facts"><span>直線で約3\.9km<\/span>/);
    expect(markup).not.toContain("<h2>つくば市");
  });

  it("puts the parks without a position after the list under a heading of their own, with no distance", () => {
    const [near, rest] = nearest().split("位置の情報なし（1件）");
    expect(near).not.toContain("中央公園");
    expect(rest).toContain("中央公園");
    expect(rest).not.toContain("直線で");
    expect(nearest([byId("p2")])).not.toContain("位置の情報なし");
    expect(nearest([byId("p3")])).not.toContain("駅から近い順");
  });

  it("shows twenty at first and says on the button how many are left, with no button when there are twenty or fewer", () => {
    expect(nearest(many(20)).match(/<li>/g)).toHaveLength(20);
    expect(nearest(many(20))).not.toContain("<button");
    const markup = nearest(many(21));
    expect(markup.match(/<li>/g)).toHaveLength(20);
    expect(markup).toContain("もっと見る（残り1件）");
  });

  it("goes back to the first twenty when the station, the city or a filter changes, so a long list is not left open", () => {
    expect(finder).toContain('key={[station.id, city, ...features].join()}');
  });

  it("keeps the station while the filters change, and starts by city again when a link opens the map for another city, whose parks may be far from it", () => {
    expect(finder).toContain("const { filter, station } = choice?.search === search ? choice : { filter: { ...NO_FILTER, city: linkedCity }, station: null };");
    expect(finder).toContain("setChoice({ search, station, filter: next })");
  });

  it("credits the railway data of the ministry, as its terms ask, while a station is chosen", () => {
    expect(html(<PositionNote parks={[byId("p2")]} station={tsukuba} />)).toContain("駅の位置は国土交通省「国土数値情報（鉄道データ）」（2023年）を加工して作成。");
    expect(html(<PositionNote parks={parks} />)).not.toContain("鉄道データ");
  });
});

describe("when the park map is drawn", () => {
  const body = (source: string, name: string) => source.slice(source.indexOf(name), source.indexOf("\n}\n", source.indexOf(name)));

  it("reads the parks for a visit and not by the build, both for the page and its title, since what the build read comes back whenever nobody opened the page for an hour", () => {
    expect(body(parkMapPage, "export function ParkMapPage")).toMatch(/<Suspense[^]*<CurrentParkMap \/>[^]*<\/Suspense>/);
    expect(body(parkMapPage, "async function CurrentParkMap")).toContain("  await connection();");
    expect(body(mapRoute, "async function generateMetadata")).toContain("  await connection();");
  });

  it("is drawn once in five minutes for all visitors of a server", () => {
    const code = body(parkMapPage, "async function CachedParkMap");
    expect(code).toContain('"use cache";');
    expect(code).toContain("cacheLife(PUBLIC_CACHE_LIFE);");
    expect(code).toContain("cacheTag(PUBLIC_DATA_TAG);");
  });

  it("brings a reader who comes back from a park to where they were in the list, which the browser cannot do before the list has arrived", () => {
    expect(body(parkMapPage, "async function CurrentParkMap")).toContain("<GoToHash />");
  });
});
