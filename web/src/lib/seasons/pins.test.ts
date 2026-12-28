import { describe, expect, it } from "vitest";
import { backgroundMissing, groupPins } from "./pins";

const ids = (groups: { id: string }[][]) => groups.map((group) => group.map((pin) => pin.id));

describe("pins that overlap", () => {
  it("puts pins too close to be pressed apart into one group, and leaves the others alone", () => {
    expect(ids(groupPins([{ id: "a", x: 0, y: 0 }, { id: "b", x: 10, y: 0 }, { id: "c", x: 100, y: 0 }], 30))).toEqual([["a", "b"], ["c"]]);
  });

  it("measures from the first pin of a group, so a row of pins along a river does not join into one group across the whole map", () => {
    const row = [0, 20, 40, 60].map((x) => ({ id: `${x}`, x, y: 0 }));
    expect(ids(groupPins(row, 30))).toEqual([["0", "20"], ["40", "60"]]);
  });

  it("keeps every pin exactly once", () => {
    const pins = Array.from({ length: 38 }, (_, i) => ({ id: `${i}`, x: (i * 37) % 200, y: (i * 53) % 300 }));
    expect(groupPins(pins, 30).flat().map((pin) => pin.id).sort()).toEqual(pins.map((pin) => pin.id).sort());
  });

  it("does not group at all with a distance of 0, which is used at the closest zoom so that every pin can be reached", () => {
    expect(groupPins([{ id: "a", x: 0, y: 0 }, { id: "b", x: 0, y: 0 }], 0)).toHaveLength(2);
  });
});

describe("background of the map", () => {
  it("is missing when at least half of its tiles failed, and not for a single gap, whichever tile arrives last", () => {
    expect(backgroundMissing({ loaded: 0, failed: 6 })).toBe(true);
    expect(backgroundMissing({ loaded: 3, failed: 3 })).toBe(true);
    expect(backgroundMissing({ loaded: 5, failed: 1 })).toBe(false);
  });

  it("is not missing when nothing had to be loaded, which happens while zooming over tiles already there", () => {
    expect(backgroundMissing({ loaded: 0, failed: 0 })).toBe(false);
  });
});
