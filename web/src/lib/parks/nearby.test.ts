import { describe, expect, it } from "vitest";
import type { NearbyPlaceRow } from "@/lib/search/mappers";
import repository from "@/lib/search/repository.ts?raw";
import { nearbyPins, pinLayout, placePositionFrom } from "./nearby";
import type { Park } from "./parks";

const row = (public_id: string, distance_m: number) => ({ public_id, distance_m, name: public_id, kind: "spot" }) as NearbyPlaceRow;
const park = (id: string, over: Partial<Park> = {}): Park => ({
  id, name: id, city: null, address: null, point: { lat: 36.08, lng: 140.11 }, approximate: false, features: [], ...over,
});

describe("nearbyPins", () => {
  it("numbers the parks from 1 in the order of the list, which goes from the nearest, and gives each the distance the list shows", () => {
    const pins = nearbyPins([row("near", 320), row("far", 1240)], [park("far"), park("other"), park("near")]);
    expect(pins.map(({ number, park: { id }, distance }) => [number, id, distance])).toEqual([[1, "near", "約300m"], [2, "far", "約1.2km"]]);
  });

  it("keeps the numbers of the list when a park has no position in the list of parks, which is read apart and may be an hour older, so a number never names another park", () => {
    expect(nearbyPins([row("gone", 100), row("unplaced", 200), row("b", 300)], [park("b"), park("unplaced", { point: null })]).map(({ number, park: { id } }) => [number, id])).toEqual([[3, "b"]]);
  });

  it("has nothing for a place with no park near", () => {
    expect(nearbyPins([], [park("a")])).toEqual([]);
  });
});

describe("the position of the place itself", () => {
  const LOCATION = "0101000020E610000045F5D6C056826140C009850838084240";

  it("is read with whether it was worked out from the address, which the page has to say", () => {
    expect(placePositionFrom({ location: LOCATION, entities: { matched: "address" } })).toEqual({ point: { lat: 36.06421, lng: 140.07309 }, approximate: true });
    expect(placePositionFrom({ location: LOCATION, entities: { matched: null } })?.approximate).toBe(false);
  });

  it("is nothing, and not a guess, for a place that has none, or that is not public any more", () => {
    expect(placePositionFrom({ location: null, entities: { matched: null } })).toBeNull();
    expect(placePositionFrom(null)).toBeNull();
  });

  it("is read only for public places, and apart from get_entity, which keeps positions worked out from an address out of the structured data", () => {
    const body = repository.slice(repository.indexOf("export async function placePosition("));
    expect(body.slice(0, body.indexOf("\n}\n"))).toMatch(/"use cache: remote";\n {2}publicCache\(\);[\s\S]*\.in\("entities\.status", \["published", "stale"\]\)/);
  });
});

describe("pinLayout", () => {
  const here = { x: 100, y: 100, name: "図書館" };
  const pin = (number: number, x: number, y: number, name = "公園") => ({ id: `p${number}`, number, name, x, y });

  it("leaves a park that stands clear of the place where it is", () => {
    const { spots } = pinLayout(here, [pin(1, 160, 100)], true);
    expect(spots.map(({ x, y, group }) => [x, y, group.map((p) => p.number)])).toEqual([[160, 100, [1]]]);
  });

  it("moves a park out from under the mark of the place, in the direction it lies, so that both can be seen and the park pressed", () => {
    const { spots: [north] } = pinLayout(here, [pin(1, 100, 78)], true);
    expect(north.x).toBe(100);
    expect(north.y).toBeLessThanOrEqual(50);
    const { spots: [same] } = pinLayout(here, [pin(1, 100, 100)], true);
    expect(same.y - here.y).toBeGreaterThan(0);
    expect(same.y - here.y).toBeLessThan(16);
  });

  it("gathers parks that would cover each other into one pin that keeps all their numbers in order", () => {
    const { spots } = pinLayout(here, [pin(1, 200, 100), pin(3, 260, 100), pin(4, 210, 100)], true);
    expect(spots.map(({ group }) => group.map((p) => p.number))).toEqual([[1, 4], [3]]);
    expect(spots[0].x).toBe(205);
  });

  it("goes on gathering while a pin made wide by its numbers still covers a neighbour, so no number is hidden", () => {
    const { spots } = pinLayout(here, [pin(1, 200, 200), pin(2, 172, 208), pin(3, 215, 205)], true);
    expect(spots.map(({ group }) => group.map((p) => p.number))).toEqual([[1, 2, 3]]);
  });

  it("sets parks of the same position side by side at the closest zoom, where nothing is gathered any more", () => {
    const { spots } = pinLayout(here, [pin(1, 300, 300), pin(2, 300, 300)], false);
    expect(spots.map(({ x }) => x)).toEqual([300, 332]);
  });

  it("names the place itself, above its mark when a park is in the way below, and not at all when one is in the way on both sides, since the page is about that place and a covered number could not be found in the list", () => {
    expect(pinLayout(here, [], true).label).toBe("below");
    expect(pinLayout(here, [pin(1, 100, 125)], true).label).toBe("above");
    expect(pinLayout(here, [pin(1, 100, 125), pin(2, 131, 77)], true).label).toBe("above");
    expect(pinLayout(here, [pin(1, 100, 125), pin(2, 100, 40)], true).label).toBeNull();
  });

  it("names a park only where its name covers neither another pin nor the name of the place", () => {
    expect([...pinLayout(here, [pin(1, 200, 100)], true).named]).toEqual(["p1"]);
    expect([...pinLayout(here, [pin(1, 160, 100, "とても長い名前の公園")], true).named]).toEqual([]);
    expect([...pinLayout(here, [pin(1, 200, 100), pin(2, 205, 100)], true).named]).toEqual([]);
  });
});
