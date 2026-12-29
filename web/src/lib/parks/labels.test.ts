import { describe, expect, it } from "vitest";
import { besideEachOther, namesWithRoom, stationBox } from "./labels";

const pin = (id: string, x: number, y: number, name: string | null = "中央公園") => ({ id, x, y, name });

describe("namesWithRoom", () => {
  it("names every pin that stands apart", () => {
    expect([...namesWithRoom([pin("a", 0, 0), pin("b", 200, 0)])]).toEqual(["a", "b"]);
  });

  it("names only the first of two pins whose names would run into each other, since the other can still be pressed", () => {
    expect([...namesWithRoom([pin("a", 0, 0), pin("b", 50, 0)])]).toEqual(["a"]);
  });

  it("never writes a name across another pin, named or not, such as one that stands for a group", () => {
    expect([...namesWithRoom([pin("a", 0, 0), pin("group", 10, 28, null)])]).toEqual([]);
  });

  it("takes a long name as cut to the width the style sheet gives it, so it does not silence pins far away", () => {
    expect([...namesWithRoom([pin("a", 0, 0, "と".repeat(40)), pin("b", 200, 0)])]).toEqual(["a", "b"]);
  });
});

describe("stationBox", () => {
  it("keeps the name of a park off the station and off its name, which stands above it and is always shown", () => {
    const station = stationBox({ x: 100, y: 100, name: "つくば駅" });
    expect([...namesWithRoom([pin("on it", 100, 85), pin("beside", 220, 85), pin("on its name", 100, 65)], [station])]).toEqual(["beside"]);
  });

  it("reaches as far as the name is long", () => {
    const names = (name: string) => [...namesWithRoom([pin("a", 170, 60)], [stationBox({ x: 100, y: 100, name })])];
    expect(names("牛久駅")).toEqual(["a"]);
    expect(names("ひたち野うしく駅")).toEqual([]);
  });
});

describe("besideEachOther", () => {
  it("sets parks of one and the same position side by side, since the closest zoom no longer groups them and the lower pin could not be pressed, such as 筑波山梅林 and 筑波山の山桜", () => {
    expect(besideEachOther([{ id: "a", x: 5, y: 7 }, { id: "b", x: 5, y: 7 }, { id: "c", x: 5, y: 7 }])).toEqual([
      { id: "a", x: 5, y: 7 },
      { id: "b", x: 37, y: 7 },
      { id: "c", x: 69, y: 7 },
    ]);
  });

  it("leaves every pin with a position of its own where it is, however close, since moving it would make it wrong", () => {
    const pins = [{ id: "a", x: 5, y: 7 }, { id: "b", x: 6, y: 7 }];
    expect(besideEachOther(pins)).toEqual(pins);
  });
});
