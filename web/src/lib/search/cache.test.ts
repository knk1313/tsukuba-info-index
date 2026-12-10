import { describe, expect, it } from "vitest";
import actions from "../admin/actions.ts?raw";
import repository from "./repository.ts?raw";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG, eventSearchArgs } from "./cache";
import { parseEventQuery } from "./params";

const PUBLIC_READS = [
  "loadEvents",
  "searchPlaces",
  "loadGetEntity",
  "loadListCities",
  "loadListCategories",
  "listIndexableEntities",
  "loadListRegions",
  "loadRegionCounts",
];

function body(name: string): string {
  const start = repository.search(new RegExp(`async function ${name}\\(`));
  expect(start, name).toBeGreaterThan(-1);
  return repository.slice(start, repository.indexOf("\n}\n", start));
}

describe("public data cache", () => {
  it("keeps every public read in the cache shared by all server instances, under one tag", () => {
    for (const name of PUBLIC_READS) {
      const code = body(name);
      expect(code, name).toContain('"use cache: remote";');
      expect(code, name).toContain("publicCache();");
    }
    expect(repository).toContain("cacheTag(PUBLIC_DATA_TAG)");
  });

  it("serves cached data for a minute without asking, refreshes it in the background after five minutes, and drops it after an hour", () => {
    expect(PUBLIC_CACHE_LIFE).toEqual({ stale: 60, revalidate: 300, expire: 3600 });
    expect(PUBLIC_DATA_TAG).toBe("public-data");
  });

  it("builds the same event search key for any time of the same day in Japan, so a request does not miss the cache by its clock", () => {
    const query = parseEventQuery({ date: "weekend" });
    const morning = eventSearchArgs(query, new Date("2026-12-10T00:30:00+09:00"), 20);
    const night = eventSearchArgs(query, new Date("2026-12-10T23:50:00+09:00"), 20);
    expect(morning).toEqual(night);
    expect(morning.day).toBe("2026-12-10");
  });

  it("builds a new key when the day changes in Japan, so ended events and date presets move with the date", () => {
    const query = parseEventQuery({});
    const today = eventSearchArgs(query, new Date("2026-12-10T23:50:00+09:00"), 20);
    const tomorrow = eventSearchArgs(query, new Date("2026-12-11T00:10:00+09:00"), 20);
    expect(today.day).not.toBe(tomorrow.day);
  });

  it("drops the cached public data whenever the admin changes data, so approvals show up at once", () => {
    const refresh = actions.slice(actions.indexOf("function refresh()"), actions.indexOf("\n}\n", actions.indexOf("function refresh()")));
    expect(refresh).toContain("updateTag(PUBLIC_DATA_TAG)");
  });
});
