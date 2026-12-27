import { describe, expect, it } from "vitest";
import { PLACE_KINDS } from "@/lib/places";
import { unknownAmenityNote } from "./filters";

describe("unknownAmenityNote", () => {
  it("tells that places whose amenities are not known are left out, so an empty result is not read as there being none", () => {
    expect(unknownAmenityNote(PLACE_KINDS.spot, ["playground"])).toBe(
      "「遊具」の情報がない公園・スポットは、結果に含めていません。",
    );
    expect(unknownAmenityNote(PLACE_KINDS.spot, ["parking", "sandbox"])).toBe(
      "「砂場」「駐車場」の情報がない公園・スポットは、結果に含めていません。",
    );
  });

  it("names the condition itself, not the wording of its checkbox", () => {
    expect(unknownAmenityNote(PLACE_KINDS.workspace, ["food_allowed"])).toBe("「飲食」の情報がない作業場所は、結果に含めていません。");
  });

  it("says nothing without an amenity condition", () => {
    expect(unknownAmenityNote(PLACE_KINDS.spot, [])).toBeNull();
  });
});

describe("the park list", () => {
  it("offers play equipment and a sandbox before parking, and the other kinds of places do not offer them", () => {
    expect(PLACE_KINDS.spot.amenityFilters).toEqual(["playground", "sandbox", "parking"]);
    expect(PLACE_KINDS.facility.amenityFilters).not.toContain("playground");
    expect(PLACE_KINDS.workspace.amenityFilters).not.toContain("playground");
  });
});
