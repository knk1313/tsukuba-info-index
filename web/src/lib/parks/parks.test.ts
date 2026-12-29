import { describe, expect, it } from "vitest";
import { NO_FILTER, byCity, cityCounts, cityFromSearch, filterParks, parkMapHref, toParks, type ParkRow } from "./parks";

const cities = {
  tsukuba: { slug: "tsukuba", name: "つくば市", sort_order: 10 },
  moriya: { slug: "moriya", name: "守谷市", sort_order: 50 },
};
const row = (name: string, over: Partial<Omit<ParkRow, "entities">> = {}, entity: Partial<ParkRow["entities"]> = {}): ParkRow => ({
  address: "茨城県つくば市二の宮1",
  location: "0101000020E610000045F5D6C056826140C009850838084240",
  is_free: null,
  place_amenities: [],
  ...over,
  entities: { public_id: name, name, matched: null, cities: cities.tsukuba, ...entity },
});
const amenities = (values: Record<string, string>) => ({ place_amenities: Object.entries(values).map(([amenity, value]) => ({ amenity, value })) });
const names = (parks: readonly { name: string }[]) => parks.map((park) => park.name);

describe("toParks", () => {
  it("names only what a park is known to have, leaving out what it lacks, what is unknown and what is not one of the four filters", () => {
    const [park] = toParks([row("a", { ...amenities({ playground: "yes", sandbox: "unknown", parking: "no", wifi: "yes" }), is_free: true })]);
    expect(park.features).toEqual(["playground", "free"]);
    expect(toParks([row("b", { is_free: false })])[0].features).toEqual([]);
    expect(toParks([row("c")])[0].features).toEqual([]);
  });

  it("keeps a park without a readable position, only without a point, so the list still has it", () => {
    const parks = toParks([row("a", { location: null }), row("b", { location: "broken" })]);
    expect(parks.map((park) => park.point)).toEqual([null, null]);
  });

  it("marks a position worked out from the address, which needs its source credited and is only near the park", () => {
    expect(toParks([row("a", {}, { matched: "address" }), row("b")]).map((park) => park.approximate)).toEqual([true, false]);
    expect(toParks([row("a", { location: null }, { matched: "address" })])[0].approximate).toBe(false);
  });

  it("puts the parks in the order of the cities on the rest of the site, then by name, and a park without a city last", () => {
    const parks = toParks([row("い", {}, { cities: null }), row("う", {}, { cities: cities.moriya }), row("え"), row("あ")]);
    expect(names(parks)).toEqual(["あ", "え", "う", "い"]);
  });
});

describe("filterParks", () => {
  const parks = toParks([
    row("all", { ...amenities({ playground: "yes", sandbox: "yes", parking: "yes" }), is_free: true }),
    row("play", amenities({ playground: "yes", parking: "no" })),
    row("unknown", amenities({ playground: "unknown" })),
    row("moriya", amenities({ playground: "yes", parking: "yes" }), { cities: cities.moriya }),
    row("nowhere", {}, { cities: null }),
  ]);

  it("shows every park until something is chosen", () => {
    expect(filterParks(parks, NO_FILTER)).toHaveLength(5);
  });

  it("keeps only the parks known to have the thing, never one where it is unknown", () => {
    expect(names(filterParks(parks, { city: null, features: ["playground"] }))).toEqual(["all", "play", "moriya"]);
  });

  it("asks for all the chosen things at once, and for the city too", () => {
    expect(names(filterParks(parks, { city: null, features: ["playground", "parking"] }))).toEqual(["all", "moriya"]);
    expect(names(filterParks(parks, { city: "moriya", features: ["playground", "parking"] }))).toEqual(["moriya"]);
  });

  it("can end with none", () => {
    expect(filterParks(parks, { city: "moriya", features: ["free"] })).toEqual([]);
    expect(filterParks([], NO_FILTER)).toEqual([]);
  });

  it("counts for each city what choosing it would show with the things already chosen, and keeps a city with none, so the menu never changes under the hand", () => {
    expect(cityCounts(parks, [])).toEqual([
      { slug: "tsukuba", name: "つくば市", count: 3 },
      { slug: "moriya", name: "守谷市", count: 1 },
    ]);
    expect(cityCounts(parks, ["free"]).map((city) => city.count)).toEqual([1, 0]);
  });

  it("splits the parks by city for the list, and gives the parks without a city a heading of their own", () => {
    expect(byCity(parks).map(({ name, parks: own }) => [name, own.length])).toEqual([["つくば市", 3], ["守谷市", 1], ["そのほか", 1]]);
  });
});

describe("the address of the map", () => {
  it("opens with one city chosen when a page about that city links to it", () => {
    expect(parkMapHref()).toBe("/spots/map");
    expect(parkMapHref("tsukuba")).toBe("/spots/map?city=tsukuba");
    expect(cityFromSearch("?city=tsukuba", ["tsukuba", "moriya"])).toBe("tsukuba");
  });

  it("shows every city when the address names none or one without a park", () => {
    for (const search of ["", "?city=", "?city=toride", "?utm_source=x"]) expect(cityFromSearch(search, ["tsukuba"])).toBeNull();
  });
});
