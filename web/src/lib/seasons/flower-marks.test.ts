import { describe, expect, it } from "vitest";
import { SEASON_GUIDES } from "./index";
import { FLOWER_MARKS } from "./flower-marks";

describe("flower marks", () => {
  it("has a flower for every page with a map, since the page name picks the flower", () => {
    for (const guide of SEASON_GUIDES) expect(FLOWER_MARKS[guide.slug]).toBeDefined();
  });
});
