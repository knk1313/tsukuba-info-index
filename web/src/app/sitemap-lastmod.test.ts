import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REGION_SUMMARIES_CHANGED_ON } from "@/site/changed-on";
import sitemap from "./sitemap";

interface Answer {
  data: unknown[] | null;
  error: { message: string } | null;
}

const answers = new Map<string, Answer>();
const orders: string[] = [];

function reading(name: string) {
  const answer = answers.get(name) ?? { data: [], error: null };
  let rows = answer.data;
  const query = {
    select: () => query,
    in: () => query,
    eq: () => query,
    like: () => query,
    order: (column: string) => {
      orders.push(`${name} by ${column}`);
      return query;
    },
    range: (from: number, to: number) => {
      rows = rows && rows.slice(from, to + 1);
      return query;
    },
    then: (resolve: (value: Answer) => void) => resolve({ data: rows, error: answer.error }),
  };
  return query;
}

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/supabase", () => ({ publicClient: () => ({ from: reading, rpc: reading }) }));

const place = (public_id: string) => ({ public_id, kind: "facility", last_verified_at: "2099-01-01T00:00:00+00:00", events: [] });

async function lastmods(): Promise<Record<string, unknown>> {
  return Object.fromEntries((await sitemap()).map((entry) => [new URL(entry.url).pathname + new URL(entry.url).search, entry.lastModified]));
}

describe("the dates in the sitemap", () => {
  beforeEach(() => {
    answers.clear();
    orders.length = 0;
    vi.useFakeTimers({ now: new Date("2027-02-01T12:00:00+09:00"), toFake: ["Date"] });
    answers.set("entities", { data: [place("a000000001"), place("a000000002")], error: null });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("follow the day the record changed and never the day its source was last matched, which moves while nothing on the page does", async () => {
    answers.set("entity_content_changes", { data: [{ public_id: "a000000001", changed_at: "2027-01-20T01:00:00+00:00" }, { public_id: "a000000002", changed_at: "2026-12-10T01:00:00+00:00" }], error: null });
    const dates = await lastmods();
    expect(dates["/facilities/a000000001"]).toBe("2027-01-20T01:00:00+00:00");
    expect(dates["/facilities/a000000002"]).toBe("2026-12-29");
  });

  it("are left out of the detail pages while the database cannot answer, for example before the migration is applied, and the sitemap still lists every page", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    answers.set("entity_content_changes", { data: null, error: { message: "Could not find the function public.entity_content_changes without parameters in the schema cache" } });
    const dates = await lastmods();
    expect(dates).toHaveProperty(["/facilities/a000000001"], undefined);
    expect(dates).toHaveProperty(["/facilities/a000000002"], undefined);
    expect(dates["/seasons/ume"]).toBeDefined();
  });

  it("are left out for a record that is missing from the answer", async () => {
    answers.set("entity_content_changes", { data: [{ public_id: "a000000001", changed_at: "2027-01-20T01:00:00+00:00" }], error: null });
    expect(await lastmods()).toHaveProperty(["/facilities/a000000002"], undefined);
  });

  it("cover more records than one answer of the API can hold, read in the order of the id so that no page skips one", async () => {
    const ids = Array.from({ length: 1001 }, (_, i) => `b${String(i).padStart(9, "0")}`);
    answers.set("entities", { data: ids.map(place), error: null });
    answers.set("entity_content_changes", { data: ids.map((public_id) => ({ public_id, changed_at: "2027-01-20T01:00:00+00:00" })), error: null });
    expect((await lastmods())["/facilities/b000001000"]).toBe("2027-01-20T01:00:00+00:00");
    expect(orders).toContain("entity_content_changes by public_id");
  });

  const withRegions = () => {
    answers.set("list_regions", {
      data: [
        { slug: "tsukuba", name: "つくば市", region_type: "city", description: null },
        { slug: "tsukuba-station", name: "つくば駅周辺", region_type: "area", description: null },
      ],
      error: null,
    });
    answers.set("region_counts", {
      data: [
        { kind: "event", category_slug: "kids", category_name: "子供向け", count: 12 },
        { kind: "facility", category_slug: "library", category_name: "図書館", count: 12 },
      ],
      error: null,
    });
  };

  it("are not given to lists, whose first page can stay the same while a record further down, or a value that no card shows, has changed", async () => {
    withRegions();
    answers.set("entity_content_changes", { data: [{ public_id: "a000000001", changed_at: "2027-01-20T01:00:00+00:00" }], error: null });
    const dates = await lastmods();
    for (const path of ["/", "/facilities", "/areas", "/areas/tsukuba/events", "/areas/tsukuba/events/kids", "/areas/tsukuba/facilities", "/areas/tsukuba/facilities/library"]) {
      expect(dates, path).toHaveProperty([path], undefined);
    }
  });

  it("give the summary of every city and area the day the summaries themselves last changed, so that search engines come back to the ones they last read while those were still kept out of search results", async () => {
    withRegions();
    const dates = await lastmods();
    expect(dates["/areas/tsukuba"]).toBe(REGION_SUMMARIES_CHANGED_ON);
    expect(dates["/areas/tsukuba-station"]).toBe(REGION_SUMMARIES_CHANGED_ON);
  });

  it("do not move a summary when one of its records changes, for the same reason that lists have no date: the few cards it shows may be the same as before", async () => {
    withRegions();
    answers.set("entity_content_changes", { data: [{ public_id: "a000000001", changed_at: "2027-01-20T01:00:00+00:00" }], error: null });
    expect((await lastmods())["/areas/tsukuba"]).toBe(REGION_SUMMARIES_CHANGED_ON);
  });
});
