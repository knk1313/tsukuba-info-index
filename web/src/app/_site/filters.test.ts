import { describe, expect, it } from "vitest";
import { PLACE_KINDS, type PlaceKindConfig } from "@/lib/places";
import { SITE } from "@/site";
import { placeFilterGroups, unknownAmenityNote } from "./filters";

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
    expect(unknownAmenityNote(PLACE_KINDS.facility, ["food_allowed"])).toBe("「飲食」の情報がない公共施設は、結果に含めていません。");
  });

  it("says nothing without an amenity condition", () => {
    expect(unknownAmenityNote(PLACE_KINDS.spot, [])).toBeNull();
  });
});

describe("the park list", () => {
  it("offers play equipment and a sandbox before parking, and the other kinds of places do not offer them", () => {
    expect(PLACE_KINDS.spot.amenityFilters).toEqual(["playground", "sandbox", "parking"]);
    expect(PLACE_KINDS.facility.amenityFilters).not.toContain("playground");
  });
});

describe("the filters of a kind of place", () => {
  const names = (config: PlaceKindConfig) => placeFilterGroups([], [], config).map(({ name }) => name);

  it("have the fee only where the site says the source gives it, since a filter on a value nobody has filled in finds nothing", () => {
    expect(names({ ...PLACE_KINDS.spot, feeFilter: true })).toContain("fee");
    expect(names({ ...PLACE_KINDS.spot, feeFilter: false })).not.toContain("fee");
    for (const kind of ["facility", "spot"] as const) expect(names(PLACE_KINDS[kind]).includes("fee")).toBe(SITE.feeFilter[kind]);
  });
});
