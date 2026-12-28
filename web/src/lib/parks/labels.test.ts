import { describe, expect, it } from "vitest";
import { namesWithRoom } from "./labels";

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
