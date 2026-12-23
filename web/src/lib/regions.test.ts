import { describe, expect, it } from "vitest";
import { REGION_KINDS, listLabel, regionKind, regionPath, regionTotal, scopeFor, summarize } from "./regions";

describe("regions", () => {
  it("scopes a city by municipality and an area by its drawn boundary", () => {
    expect(scopeFor({ slug: "tsukuba", region_type: "city" })).toEqual({ cities: ["tsukuba"], areas: [] });
    expect(scopeFor({ slug: "tsukuba-station", region_type: "area" })).toEqual({ cities: [], areas: ["tsukuba-station"] });
  });

  it("builds nested region paths", () => {
    expect(regionPath("tsukuba")).toBe("/areas/tsukuba");
    expect(regionPath("tsukuba", "facilities", "library")).toBe("/areas/tsukuba/facilities/library");
  });

  it("accepts the four list kinds as path segments and nothing else", () => {
    expect(regionKind("spots")?.kind).toBe("spot");
    expect(regionKind("workspaces")?.kind).toBe("workspace");
    expect(regionKind("cafes")).toBeNull();
  });

  it("sums counts per kind and keeps categories with names", () => {
    const summaries = summarize([
      { kind: "facility", category_slug: "library", category_name: "図書館", count: 3 },
      { kind: "facility", category_slug: null, category_name: null, count: 2 },
      { kind: "spot", category_slug: "park", category_name: "公園", count: 7 },
    ]);
    expect(summaries.map((s) => [s.kind.kind, s.total])).toEqual([
      ["event", 0],
      ["facility", 5],
      ["spot", 7],
      ["workspace", 0],
    ]);
    expect(summaries[1].categories).toEqual([{ slug: "library", name: "図書館", count: 3 }]);
    expect(regionTotal(summaries)).toBe(12);
  });

  it("names a category list of events with the word for events, so 子供向け reads as 子供向けのイベント and 地域イベント is not doubled", () => {
    const [events, facilities] = REGION_KINDS;
    expect(listLabel(events, "子供向け")).toBe("子供向けのイベント");
    expect(listLabel(events, "地域イベント")).toBe("地域イベント");
    expect(listLabel(facilities, "図書館")).toBe("図書館");
    expect(listLabel(events, null)).toBe("イベント");
    expect(listLabel(facilities, undefined)).toBe("公共施設");
  });
});
