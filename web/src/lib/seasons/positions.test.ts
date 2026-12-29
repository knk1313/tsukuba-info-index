import { describe, expect, it } from "vitest";
import { SEASON_GUIDES } from ".";
import { SPOT_POSITIONS } from "./positions";

const spots = SEASON_GUIDES.flatMap((guide) => guide.spots);

describe("positions of the places", () => {
  it("has a position for every place, so no place is missing from the map without anyone noticing", () => {
    expect(spots.filter((spot) => !SPOT_POSITIONS[spot.id]).map((spot) => spot.id)).toEqual([]);
  });

  it("has no position left over for a place that is no longer on a page", () => {
    const ids = new Set(spots.map((spot) => spot.id));
    expect(Object.keys(SPOT_POSITIONS).filter((id) => !ids.has(id))).toEqual([]);
  });

  it("lies within the area the site covers, which catches latitude and longitude written the wrong way round", () => {
    for (const [id, { lat, lng }] of Object.entries(SPOT_POSITIONS)) {
      expect(lat > 35.85 && lat < 36.26, id).toBe(true);
      expect(lng > 139.85 && lng < 140.35, id).toBe(true);
    }
  });

  it("says what the pin stands on where the place is a street, a river bank or a mountain and one point cannot be the whole of it", () => {
    for (const id of ["norin-sakura-dori", "rinrin-road", "tsukubasan", "hokyosan", "sakuragawa", "shinkawa", "sanuma"]) {
      expect(SPOT_POSITIONS[id].marks, id).toBeTruthy();
    }
  });
});
