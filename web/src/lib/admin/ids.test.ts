import { describe, expect, it } from "vitest";
import { isUuid } from "./ids";

describe("ids in admin URLs", () => {
  it("accepts a UUID in any letter case", () => {
    expect(isUuid("3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d")).toBe(true);
    expect(isUuid("3F2B1C4D-5E6F-4A7B-8C9D-0E1F2A3B4C5D")).toBe(true);
  });

  it("rejects anything else before it reaches the database, so a typo shows not found instead of an error", () => {
    for (const value of ["", "123", "3f2b1c4d-5e6f-4a7b-8c9d", "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5dx", "a272fb76a7"]) {
      expect(isUuid(value)).toBe(false);
    }
  });
});
