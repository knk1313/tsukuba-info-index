import { describe, expect, it, vi } from "vitest";
import { KINDS } from "@/site/sections";
import { regionListMetadata } from "../../app/_site/RegionPages";
import sitemap from "../../app/sitemap";
import { regionListIndexable } from "./config";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {} }));

vi.mock("@/lib/search/repository", () => {
  const row = (kind: string, category_slug: string, count: number) => ({ kind, category_slug, category_name: category_slug, count });
  const counts: Record<string, ReturnType<typeof row>[]> = {
    "yokohama-nishi": [row("event", "kids", 1), row("facility", "library", 4)],
    "yokohama-naka": [row("event", "kids", 4), row("event", "sports", 5), row("facility", "library", 5)],
    "yokohama-sakae": [],
    "minato-mirai": [row("event", "kids", 4)],
    kannai: [row("event", "kids", 5)],
  };
  const none = async () => ({ items: [], total: 0, page: 1, totalPages: 1 });
  return {
    listRegions: async () =>
      Object.keys(counts).map((slug) => ({
        slug,
        name: slug,
        region_type: slug === "minato-mirai" || slug === "kannai" ? "area" : "city",
        description: null,
      })),
    regionCounts: async (slug: string) => counts[slug] ?? [],
    listCategories: async () => [],
    listIndexableEntities: async () => [],
    contentChangedAt: async () => new Map(),
    searchEvents: none,
    searchPlaces: none,
  };
});

const city = "city" as const;
const area = "area" as const;

describe("which lists under a region are offered to search engines", () => {
  it("offers a city's event list from its first event, since 「中区 イベント」 is meant to land on it, and accepts that a list of one event is thin", () => {
    expect(regionListIndexable({ regionType: city, kind: "event", count: 1 })).toBe(true);
    expect(regionListIndexable({ regionType: city, kind: "event", count: 4 })).toBe(true);
  });

  it("keeps a city's event list out while it has no event, so an empty page is not offered; for the few minutes a count is remembered after midnight, the page may still say one event", () => {
    expect(regionListIndexable({ regionType: city, kind: "event", count: 0 })).toBe(false);
  });

  it("asks for five events of a category list even in a city, since the city's own event list already shows the same events", () => {
    expect(regionListIndexable({ regionType: city, kind: "event", category: "kids", count: 4 })).toBe(false);
    expect(regionListIndexable({ regionType: city, kind: "event", category: "kids", count: 5 })).toBe(true);
  });

  it("asks for five events in an area such as みなとみらい, since the city around it already lists them", () => {
    expect(regionListIndexable({ regionType: area, kind: "event", count: 4 })).toBe(false);
    expect(regionListIndexable({ regionType: area, kind: "event", count: 5 })).toBe(true);
  });

  it("asks for five places in the lists of every kind of place, whose number does not go up and down with the calendar", () => {
    for (const kind of KINDS.filter((k) => k !== "event")) {
      for (const category of [undefined, "park"]) {
        expect(regionListIndexable({ regionType: city, kind, category, count: 4 }), kind).toBe(false);
        expect(regionListIndexable({ regionType: city, kind, category, count: 5 }), kind).toBe(true);
      }
    }
  });

  it.each([
    ["yokohama-nishi", "events", undefined, true],
    ["yokohama-nishi", "events", "kids", false],
    ["yokohama-nishi", "facilities", undefined, false],
    ["yokohama-naka", "events", undefined, true],
    ["yokohama-naka", "events", "kids", false],
    ["yokohama-naka", "events", "sports", true],
    ["yokohama-naka", "facilities", "library", true],
    ["yokohama-sakae", "events", undefined, false],
    ["minato-mirai", "events", undefined, false],
    ["kannai", "events", undefined, true],
    ["kannai", "events", "kids", true],
  ])("answers the same in the robots tag and the sitemap for %s %s %s, so a page is never in the sitemap and closed with noindex at once", async (slug, kind, category, offered) => {
    const path = ["/areas", slug, kind, category].filter(Boolean).join("/");
    const { robots } = await regionListMetadata(Promise.resolve({ slug, kind, category }), Promise.resolve({}));
    const urls = (await sitemap()).map((entry) => new URL(entry.url).pathname);
    expect(robots).toEqual(offered ? undefined : { index: false, follow: true });
    expect(urls.includes(path)).toBe(offered);
  });
});
