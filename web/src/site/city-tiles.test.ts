import { describe, expect, it } from "vitest";
import seed from "../../../supabase/seed.sql?raw";
import { CITY_STEPS, CITY_TILE_GROUPS, type CityTile } from "./city-tiles";

const CITY_TILES = CITY_TILE_GROUPS.flatMap(({ tiles }) => tiles);

const CITY_HALLS: Record<string, [lat: number, lng: number]> = {
  shimotsuma: [36.18, 139.97],
  tsukuba: [36.08, 140.08],
  tsuchiura: [36.08, 140.2],
  joso: [36.02, 139.99],
  tsukubamirai: [35.96, 140.04],
  ushiku: [35.98, 140.15],
  ami: [36.03, 140.21],
  moriya: [35.95, 139.98],
  toride: [35.91, 140.05],
  ryugasaki: [35.91, 140.18],
};
const LAT_SLACK = 0.02;

const right = (t: CityTile) => t.col + t.cols;
const bottom = (t: CityTile) => t.row + t.rows;
const tile = (slug: string) => CITY_TILES.find((t) => t.slug === slug)!;
const overlaps = (aFrom: number, aTo: number, bFrom: number, bTo: number) => aFrom < bTo && bFrom < aTo;
const touches = (a: CityTile, b: CityTile) =>
  ((right(a) === b.col || right(b) === a.col) && overlaps(a.row, bottom(a), b.row, bottom(b))) ||
  ((bottom(a) === b.row || bottom(b) === a.row) && overlaps(a.col, right(a), b.col, right(b)));

describe("the tile map of the ten cities", () => {
  it("has one tile for each city the database starts with, so no city we cover is missing from the map", () => {
    const seeded = [...seed.matchAll(/\('([a-z]+)', '[^']+', '08', '\d+', \d+\)/g)].map((m) => m[1]);
    expect(seeded).toHaveLength(10);
    expect(CITY_TILES.map((t) => t.slug).toSorted()).toEqual(seeded.toSorted());
  });

  it("names each city as the database does, broken only at the mark, since the tile shows this name and not the one of the record", () => {
    const seeded = Object.fromEntries([...seed.matchAll(/\('([a-z]+)', '([^']+)', '08', '\d+', \d+\)/g)].map((m) => [m[1], m[2]]));
    expect(Object.fromEntries(CITY_TILES.map((t) => [t.slug, t.label.replaceAll("|", "")]))).toEqual(seeded);
  });

  it("puts a city further right only when its city hall is further east, and further down only when it is further south, give or take 0.02 degrees (about 2km)", () => {
    for (const a of CITY_TILES) {
      for (const b of CITY_TILES) {
        const [latA, lngA] = CITY_HALLS[a.slug];
        const [latB, lngB] = CITY_HALLS[b.slug];
        if (right(a) <= b.col) expect(lngA, `${a.slug} is west of ${b.slug}`).toBeLessThan(lngB);
        if (bottom(a) <= b.row) expect(latA + LAT_SLACK, `${a.slug} is north of ${b.slug}`).toBeGreaterThan(latB);
      }
    }
  });

  it("fits in four columns and four rows without two tiles on the same cell, since a fifth column would leave under 50px a tile on a 320px phone", () => {
    const cells = CITY_TILES.flatMap((t) =>
      Array.from({ length: t.rows * t.cols }, (_, i) => `${t.row + Math.floor(i / t.cols)}-${t.col + (i % t.cols)}`),
    );
    expect(new Set(cells).size).toBe(cells.length);
    for (const t of CITY_TILES) {
      expect(right(t)).toBeLessThanOrEqual(5);
      expect(bottom(t)).toBeLessThanOrEqual(5);
    }
  });

  it("draws つくば市 largest and side by side with the cities it borders", () => {
    const tsukuba = tile("tsukuba");
    for (const t of CITY_TILES) if (t !== tsukuba) expect(t.rows * t.cols).toBeLessThan(tsukuba.rows * tsukuba.cols);
    for (const slug of ["shimotsuma", "joso", "tsukubamirai", "ushiku", "tsuchiura"]) expect(touches(tsukuba, tile(slug)), slug).toBe(true);
  });

  it("keeps apart 阿見町 and つくば市, which do not border each other, with 土浦市 and 牛久市 between them", () => {
    expect(touches(tile("ami"), tile("tsukuba"))).toBe(false);
    expect(touches(tile("ami"), tile("tsuchiura"))).toBe(true);
    expect(touches(tile("ami"), tile("ushiku"))).toBe(true);
  });

  it("lists the tiles row by row from the west, so the Tab key moves over the map in reading order", () => {
    const order = CITY_TILES.map((t) => t.row * 10 + t.col);
    expect(order).toEqual(order.toSorted((a, b) => a - b));
  });
});

describe("the steps of the shades", () => {
  it("are fixed numbers of events, not shares of the busiest city, so the same shade means the same number from one week to the next", () => {
    expect(CITY_STEPS).toEqual([1, 10, 20, 50]);
  });
});
