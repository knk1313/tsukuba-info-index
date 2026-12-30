import { describe, expect, it } from "vitest";
import eventsPage from "../app/(site)/events/page.tsx?raw";
import placePages from "../app/_site/PlacePages.tsx?raw";
import { REGION_KINDS, listLabel, regionKind, regionListLabel, regionPath, regionTotal, scopeFor, summarize, withRecords } from "./regions";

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

  it("keeps only the regions that have a published record, with their totals, how many of those are events, and in the same order, so a city we do not cover such as つくばみらい市 is never offered", async () => {
    const counts: Record<string, number> = { tsukuba: 3, tsukubamirai: 0, moriya: 1 };
    const regions = Object.keys(counts).map((slug) => ({ slug, name: slug }));
    const load = async (slug: string) =>
      counts[slug]
        ? [
            { kind: "event", category_slug: null, category_name: null, count: counts[slug] - 1 },
            { kind: "facility", category_slug: null, category_name: null, count: 1 },
          ]
        : [];
    expect(await withRecords(regions, load)).toEqual([
      { slug: "tsukuba", name: "tsukuba", total: 3, events: 2 },
      { slug: "moriya", name: "moriya", total: 1, events: 0 },
    ]);
  });

  it("keeps a region already chosen in the URL even without a record, so the filter panel still shows why the list is empty and does not drop the condition on the next submit", async () => {
    const regions = [{ slug: "tsukuba" }, { slug: "tsukubamirai" }, { slug: "joso" }];
    expect(await withRecords(regions, async () => [], ["tsukubamirai"])).toEqual([{ slug: "tsukubamirai", total: 0, events: 0 }]);
  });

  it("passes the chosen cities to the filter panels of the event and place lists", () => {
    for (const source of [eventsPage, placePages]) expect(source).toContain("withRecords(all, regionCounts, query.cities)");
  });

  it("names a category list of events with the word for events, so 子供向け reads as 子供向けのイベント and 地域イベント is not doubled", () => {
    const [events, facilities] = REGION_KINDS;
    expect(listLabel(events, "子供向け")).toBe("子供向けのイベント");
    expect(listLabel(events, "地域イベント")).toBe("地域イベント");
    expect(listLabel(facilities, "図書館")).toBe("図書館");
    expect(listLabel(events, null)).toBe("イベント");
    expect(listLabel(facilities, undefined)).toBe("公共施設");
  });

  it("names a region's list of study and work places by the words people type, 自習室, 勉強スペース and コワーキングスペース, because nobody searches for 作業場所, and always puts the study places first, so the title does not flip when the counts change or are equal", () => {
    const workspaces = REGION_KINDS[3];
    const coworking = { slug: "coworking", name: "コワーキングスペース", count: 3 };
    const study = { slug: "study-room", name: "自習スペース", count: 5 };
    const both = "自習室・勉強スペース・コワーキングスペース";
    expect(regionListLabel({ kind: workspaces, total: 8, categories: [coworking, study] })).toBe(both);
    expect(regionListLabel({ kind: workspaces, total: 14, categories: [{ ...coworking, count: 9 }, study] })).toBe(both);
    expect(regionListLabel({ kind: workspaces, total: 6, categories: [coworking, { ...study, count: 3 }] })).toBe(both);
    expect(regionListLabel({ kind: workspaces, total: 5, categories: [study] })).toBe("自習室・勉強スペース");
    expect(regionListLabel({ kind: workspaces, total: 8, categories: [coworking, study] }, study)).toBe("自習室・勉強スペース");
    expect(regionListLabel({ kind: workspaces, total: 8, categories: [coworking, study] }, coworking)).toBe("コワーキングスペース");
  });

  it("falls back to 作業場所 when the two words would not cover every place on the list: another kind, a place without a kind, その他の作業場所, or an empty list", () => {
    const workspaces = REGION_KINDS[3];
    const of = (slug: string, name: string, count = 2) => ({ slug, name, count });
    const study = of("study-room", "自習スペース");
    const cafe = of("cafe", "カフェ");
    expect(regionListLabel({ kind: workspaces, total: 6, categories: [study, cafe, of("coworking", "コワーキングスペース")] })).toBe("作業場所");
    expect(regionListLabel({ kind: workspaces, total: 4, categories: [study, cafe] })).toBe("作業場所");
    expect(regionListLabel({ kind: workspaces, total: 3, categories: [study] })).toBe("作業場所");
    expect(regionListLabel({ kind: workspaces, total: 4, categories: [study, of("other", "その他の作業場所")] })).toBe("作業場所");
    expect(regionListLabel({ kind: workspaces, total: 0, categories: [] })).toBe("作業場所");
  });

  it("leaves the names of the event, facility and park lists as they are, since those words are already what people type", () => {
    const library = { slug: "library", name: "図書館", count: 5 };
    expect(regionListLabel({ kind: REGION_KINDS[1], total: 5, categories: [library] })).toBe("公共施設");
    expect(regionListLabel({ kind: REGION_KINDS[0], total: 5, categories: [{ slug: "kids", name: "子供向け", count: 5 }] }, { slug: "kids", name: "子供向け" })).toBe("子供向けのイベント");
  });
});
