import { describe, expect, it } from "vitest";
import source from "./stations.ts?raw";
import type { Park } from "./parks";
import { STATIONS, fromStation, stationFrame, stationsWithParks, type Station } from "./stations";

const station = (name: string) => STATIONS.find((s) => s.name === name) as Station;
const tsukuba = station("つくば駅");
const KM_NORTH = 1 / 111.195;
const park = (id: string, point: Park["point"]): Park => ({ id, name: id, city: null, address: null, point, approximate: false, features: [] });
const north = (id: string, km: number, from = tsukuba) => park(id, { lat: from.point.lat + km * KM_NORTH, lng: from.point.lng });
const around = (at: Station, count: number) => Array.from({ length: count }, (_, i) => north(`${at.id}${i}`, 0.1 * i, at));

describe("STATIONS", () => {
  it("holds the middle of the platform line of each station in 国土数値情報 鉄道データ (N02, 2023) to five decimals, about a metre, for つくばエクスプレス, then 関東鉄道常総線, then JR常磐線, each from the end nearer つくば or 土浦", () => {
    expect(STATIONS.map(({ name, point }) => [name, point.lat, point.lng])).toEqual([
      ["つくば駅", 36.08243, 140.11055],
      ["研究学園駅", 36.08217, 140.08228],
      ["万博記念公園駅", 36.0584, 140.05937],
      ["みどりの駅", 36.02992, 140.05621],
      ["みらい平駅", 35.99441, 140.03834],
      ["守谷駅", 35.95002, 139.99201],
      ["新守谷駅", 35.96641, 139.98578],
      ["南守谷駅", 35.93409, 140.00276],
      ["土浦駅", 36.07859, 140.20624],
      ["荒川沖駅", 36.0306, 140.16598],
      ["ひたち野うしく駅", 36.00748, 140.15835],
      ["牛久駅", 35.97518, 140.14102],
    ]);
    expect(new Set(STATIONS.map((s) => s.id)).size).toBe(STATIONS.length);
  });

  it("is fixed in the code and never looked up from the reader's side", () => {
    expect(source).not.toMatch(/fetch\(|geolocation/);
  });
});

describe("stationsWithParks", () => {
  it("offers a station only from three parks within 2km, since an order from a station with fewer starts far from it", () => {
    expect(stationsWithParks([north("a", 0.1), north("b", 1), north("c", 1.99)])).toEqual([tsukuba]);
    expect(stationsWithParks([north("a", 0.1), north("b", 1), north("c", 2.01)])).toEqual([]);
    expect(stationsWithParks([north("a", 0.1), north("b", 1), park("c", null)])).toEqual([]);
    expect(stationsWithParks([])).toEqual([]);
  });

  it("offers eight at most, those with the most parks around them, still in the order of the lines", () => {
    const few = ["研究学園駅", "土浦駅"];
    const parks = STATIONS.flatMap((s) => around(s, few.includes(s.name) ? 3 : 6));
    const names = stationsWithParks(parks).map((s) => s.name);
    expect(names).toHaveLength(8);
    for (const name of few) expect(names).not.toContain(name);
    expect(names).toEqual(STATIONS.map((s) => s.name).filter((name) => names.includes(name)));
  });
});

describe("fromStation", () => {
  it("puts the nearest first whatever its city, with the straight distance in metres", () => {
    const { near } = fromStation([north("far", 3), north("here", 0), north("mid", -1.2)], tsukuba);
    expect(near.map(({ park: { id }, meters }) => [id, Math.round(meters / 10) * 10])).toEqual([["here", 0], ["mid", 1200], ["far", 3000]]);
  });

  it("measures east and west by the narrower degrees of this latitude", () => {
    const { near } = fromStation([park("kenkyu", station("研究学園駅").point)], tsukuba);
    expect(near[0].meters).toBeGreaterThan(2500);
    expect(near[0].meters).toBeLessThan(2580);
  });

  it("keeps parks at one distance in the order they came in, and parks without a position apart instead of giving them a distance", () => {
    const { near, unplaced } = fromStation([park("x", null), north("b", 1), north("a", 1), park("y", null)], tsukuba);
    expect(near.map(({ park: { id } }) => id)).toEqual(["b", "a"]);
    expect(unplaced.map(({ id }) => id)).toEqual(["x", "y"]);
  });

  it("leaves the given list as it was", () => {
    const parks = [north("far", 3), north("near", 1)];
    fromStation(parks, tsukuba);
    expect(parks.map(({ id }) => id)).toEqual(["far", "near"]);
  });
});

describe("stationFrame", () => {
  it("frames the station and the ten parks nearest to it, so neither the station nor the head of the list is off the map", () => {
    const parks = Array.from({ length: 14 }, (_, i) => north(`p${i}`, i + 1));
    const frame = stationFrame(parks, tsukuba);
    expect(frame[0].point).toEqual(tsukuba.point);
    expect(frame.slice(1).map(({ point }) => point)).toEqual(parks.slice(0, 10).map(({ point }) => point));
  });

  it("frames the station alone when no park has a position", () => {
    expect(stationFrame([park("x", null)], tsukuba)).toHaveLength(1);
  });
});
