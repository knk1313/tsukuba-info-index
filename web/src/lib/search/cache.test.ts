import { describe, expect, it } from "vitest";
import actions from "../admin/actions.ts?raw";
import repository from "./repository.ts?raw";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG, eventSearchArgs } from "./cache";
import { parseEventQuery } from "./params";

const PUBLIC_READS = [
  "loadEvents",
  "loadSplitEvents",
  "loadEventPlaces",
  "loadPlaces",
  "loadFeaturedPlaces",
  "loadNearbyPlaces",
  "closuresToday",
  "loadGetEntity",
  "loadListCities",
  "loadListCategories",
  "listIndexableEntities",
  "loadContentChanges",
  "loadCalendarEvents",
  "loadListFacilities",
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

  it("reads the calendar for the same days on the top page and on /calendar, so both share one cached read of all days of every coming event, in pages under the limit of 1000 rows", () => {
    expect(body("calendarEvents")).toContain("loadCalendarEvents(calendarRange(now))");
    const code = body("loadCalendarEvents");
    expect(repository).toContain("async function loadCalendarEvents({ from: firstDay, to: lastDay }: DateRange, pageSize = 1000)");
    expect(code).toContain('.lte("events.event_occurrences.starts_on", lastDay)');
    expect(code).toContain('.gte("events.event_occurrences.ends_on", firstDay)');
    expect(code).toContain('.order("public_id")');
    expect(code).toContain("if (rows.length < pageSize) return all;");
  });

  it("reads the parts of split exhibitions once for every list and the calendar, whole and not only the coming ones, and lists the events as they are when that read fails", () => {
    for (const name of ["searchEvents", "calendarEvents"]) expect(body(name), name).toContain("splitEvents()");
    const code = body("loadSplitEvents");
    expect(code).not.toMatch(/\.(gte|lte)\(/);
    expect(code).toContain("isSplit(occurrences)");
    expect(code).toContain("if (rows.length < pageSize) return all;");
    expect(repository).toContain("const splitEventsOnce = cache(() => loadSplitEvents());");
    expect(body("splitEvents")).toContain("return new Map();");
  });

  it("drops the cached public data whenever the admin changes data, so approvals show up at once", () => {
    const refresh = actions.slice(actions.indexOf("function refresh()"), actions.indexOf("\n}\n", actions.indexOf("function refresh()")));
    expect(refresh).toContain("updateTag(PUBLIC_DATA_TAG)");
  });
});

describe("ids listed for prerendering", () => {
  it("lists the published ids of the kind", async () => {
    const { staticIds } = await import("./cache");
    const rows = [
      { public_id: "a1", kind: "event" },
      { public_id: "b2", kind: "spot" },
    ];
    expect(staticIds(rows, "event")).toEqual([{ id: "a1" }]);
  });

  it("can be none but an id that no entity has, for pages left to their first visit: the host gives out the copy from the build again whenever a page was not opened for longer than its copy may be kept, and that copy is as old as the last release", async () => {
    const { noneBuiltAhead, UNUSED_ID } = await import("./cache");
    expect(noneBuiltAhead()).toEqual([{ id: UNUSED_ID }]);
  });

  it("lists one id that no entity has when none is published, since Cache Components refuses an empty list", async () => {
    const { staticIds, UNUSED_ID } = await import("./cache");
    expect(staticIds([], "event")).toEqual([{ id: UNUSED_ID }]);
    expect(UNUSED_ID).toMatch(/^[0-9a-f]{10}$/);
  });
});
