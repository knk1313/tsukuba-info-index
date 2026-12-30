import { beforeEach, describe, expect, it, vi } from "vitest";
import homePage from "../app/(site)/page.tsx?raw";
import regionPages from "../app/_site/RegionPages.tsx?raw";
import { FEATURED_PLACES, featuredFirst, inRegion, toFeaturedPlaces, type FeaturedPlace, type FeaturedRow } from "./featured";
import { HOME_SECTION_SIZE } from "./home";

const answers = vi.hoisted(() => ({ calls: [] as [string, ...unknown[]][], places: { data: [] as unknown, error: null as { message: string } | null } }));

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));

vi.mock("./supabase", () => ({
  publicClient: () => ({
    from: (table: string) => {
      const query: Record<string, unknown> = {};
      let columns = "";
      for (const method of ["select", "in", "like"]) {
        query[method] = (...args: unknown[]) => {
          if (method === "select") columns = String(args[0]);
          answers.calls.push([method, ...args]);
          return query;
        };
      }
      query.then = (resolve: (value: unknown) => void) => resolve(columns.startsWith("closed_days_text") ? { data: [], error: null } : answers.places);
      answers.calls.push(["from", table]);
      return query;
    },
  }),
}));

const [firstFacility, secondFacility] = FEATURED_PLACES.facility;
const [firstSpot] = FEATURED_PLACES.spot;

const row = (public_id: string, over: Partial<FeaturedRow["entities"]> = {}): FeaturedRow => ({
  address: null,
  hours_text: "9:00〜17:00",
  fee_text: null,
  is_free: null,
  place_amenities: [{ amenity: "parking", value: "yes" }],
  entities: {
    public_id,
    name: public_id,
    kind: "facility",
    cities: { slug: "tsukuba", name: "つくば市" },
    categories: { name: "図書館" },
    entity_areas: [{ areas: { slug: "tsukuba-station", name: "つくば駅周辺" } }],
    ...over,
  },
});
const place = (public_id: string): FeaturedPlace => toFeaturedPlaces([row(firstFacility.id)]).facility.map((p) => ({ ...p, public_id }))[0];
const ids = (rows: readonly { public_id: string }[]) => rows.map((r) => r.public_id);

describe("the list of places to feature", () => {
  it("holds public ids, each once, with at least enough of each kind to fill the home page", () => {
    for (const list of Object.values(FEATURED_PLACES)) {
      expect(new Set(list.map(({ id }) => id)).size).toBe(list.length);
      expect(list.length).toBeGreaterThanOrEqual(HOME_SECTION_SIZE);
      for (const { id } of list) expect(id).toMatch(/^[0-9a-f]{10}$/);
    }
  });

  it("fills the facility section of every city that has facilities, so that no city page falls back to the order of names", () => {
    const perCity = Object.groupBy(FEATURED_PLACES.facility, ({ name }) => name.split(" ")[0]);
    expect(Object.fromEntries(Object.entries(perCity).map(([city, places]) => [city, places?.length]))).toEqual(
      Object.fromEntries(["つくば市", "土浦市", "牛久市", "守谷市", "常総市", "下妻市", "阿見町", "取手市", "龍ケ崎市"].map((city) => [city, 6])),
    );
  });

  it("puts the cities chosen by the kind of place, before search numbers exist, after all others, so that they do not take the home page", () => {
    const chosenByKind = ["牛久市", "龍ケ崎市", "取手市", "下妻市"];
    const order = FEATURED_PLACES.facility.map(({ name }) => chosenByKind.includes(name.split(" ")[0]));
    expect(order.indexOf(true)).toBeGreaterThanOrEqual(HOME_SECTION_SIZE);
    expect(order.slice(order.indexOf(true))).not.toContain(false);
  });

  it("carries a name only so that people can read the list, while the page always shows the name in the database", () => {
    expect(toFeaturedPlaces([row(firstFacility.id, { name: "新しい名称" })]).facility[0].name).toBe("新しい名称");
  });
});

describe("toFeaturedPlaces", () => {
  it("puts the places in the order of the list, whatever order the database answers in, and keeps facilities and spots apart", () => {
    const places = toFeaturedPlaces([row(secondFacility.id), row(firstSpot.id, { kind: "spot" }), row(firstFacility.id)]);
    expect(ids(places.facility)).toEqual([firstFacility.id, secondFacility.id]);
    expect(ids(places.spot)).toEqual([firstSpot.id]);
  });

  it("drops a listed id that was archived or renamed, since the database does not answer for it", () => {
    expect(ids(toFeaturedPlaces([row(secondFacility.id)]).facility)).toEqual([secondFacility.id]);
    expect(toFeaturedPlaces([])).toEqual({ facility: [], spot: [] });
  });

  it("drops a place that is now of another kind, because its card would link to a page that does not exist", () => {
    expect(toFeaturedPlaces([row(firstFacility.id, { kind: "workspace" })])).toEqual({ facility: [], spot: [] });
  });

  it("names several areas in the order of their names, as search_places does", () => {
    const areas = [{ areas: { slug: "b", name: "研究学園" } }, { areas: { slug: "a", name: "つくば駅周辺" } }];
    expect(toFeaturedPlaces([row(firstFacility.id, { entity_areas: areas })]).facility[0].area_names).toEqual(["つくば駅周辺", "研究学園"]);
  });

  it("gives a card the same values as search_places does, with no city, category or area where there is none", () => {
    expect(toFeaturedPlaces([row(firstFacility.id)]).facility[0]).toMatchObject({
      city_name: "つくば市", category_name: "図書館", area_names: ["つくば駅周辺"], hours_text: "9:00〜17:00", amenities: { parking: "yes" },
    });
    expect(toFeaturedPlaces([row(firstFacility.id, { cities: null, categories: null, entity_areas: [] })]).facility[0]).toMatchObject({
      city_name: null, category_name: null, area_names: [], city_slug: null, area_slugs: [],
    });
  });
});

describe("featuredFirst", () => {
  it("shows the listed places first and fills up with the usual order, without showing a place twice", () => {
    expect(ids(featuredFirst([place("c"), place("x")], [place("a"), place("b"), place("c"), place("d")], 4))).toEqual(["c", "x", "a", "b"]);
  });

  it("stops at the size of the section when the list has more", () => {
    expect(ids(featuredFirst([place("x"), place("y"), place("z")], [place("a")], 2))).toEqual(["x", "y"]);
  });

  it("shows the usual order alone when nothing on the list is left", () => {
    expect(ids(featuredFirst([], [place("a"), place("b")], 6))).toEqual(["a", "b"]);
  });

  it("can always fill the section from as many usual places as the section holds, even when every listed one is among them", () => {
    const usual = ["a", "b", "c", "d", "e", "f"].map(place);
    expect(ids(featuredFirst([place("f"), place("b")], usual, 6))).toEqual(["f", "b", "a", "c", "d", "e"]);
  });
});

describe("inRegion", () => {
  it("keeps the places of a city, or of an area inside a city, by slug", () => {
    const [tsukuba] = toFeaturedPlaces([row(firstFacility.id)]).facility;
    expect(inRegion({ slug: "tsukuba", region_type: "city" })(tsukuba)).toBe(true);
    expect(inRegion({ slug: "moriya", region_type: "city" })(tsukuba)).toBe(false);
    expect(inRegion({ slug: "tsukuba-station", region_type: "area" })(tsukuba)).toBe(true);
    expect(inRegion({ slug: "kenkyu-gakuen", region_type: "area" })(tsukuba)).toBe(false);
  });
});

describe("reading the featured places", () => {
  beforeEach(() => {
    answers.calls = [];
    answers.places = { data: [], error: null };
  });

  it("asks once for every listed place that is public, so the home page and all city pages share one cached read", async () => {
    const { featuredPlaces } = await import("./search/repository");
    answers.places = { data: [row(firstFacility.id)], error: null };
    expect(ids((await featuredPlaces()).facility)).toEqual([firstFacility.id]);
    expect(answers.calls).toContainEqual(["in", "entities.public_id", Object.values(FEATURED_PLACES).flat().map(({ id }) => id)]);
    expect(answers.calls).toContainEqual(["in", "entities.status", ["published", "stale"]]);
    expect(answers.calls.filter(([method, columns]) => method === "select" && !String(columns).startsWith("closed_days_text"))).toHaveLength(1);
  });

  it("keeps the page in its usual order when the read fails, and logs the failure", async () => {
    const { featuredPlaces } = await import("./search/repository");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    answers.places = { data: null, error: { message: "timeout" } };
    expect(await featuredPlaces()).toEqual({ facility: [], spot: [] });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});

describe("where the featured places are shown", () => {
  it("is the home page and the page of a city or area, for facilities and spots only", () => {
    expect(homePage).toContain("facilities: featuredFirst(featured.facility, facilities.items, HOME_SECTION_SIZE)");
    expect(homePage).toContain("spots: featuredFirst(featured.spot, spots.items, HOME_SECTION_SIZE)");
    expect(regionPages).toContain("featuredFirst(featured[kind].filter(inRegion(region)), usual, SECTION_SIZE)");
    expect([...regionPages.matchAll(/placesOf\("(\w+)"/g)].map((m) => m[1])).toEqual(["facility", "spot"]);
  });

  it("is not a list under a region, which keeps the order the visitor chose", () => {
    expect(regionPages.slice(regionPages.indexOf("async function RegionList("))).not.toContain("eatured");
  });
});
