import { describe, expect, it, vi } from "vitest";
import { createRegionGate, regionCategoryKeys, regionTarget } from "./region-gate";

describe("which requests are checked against the regions", () => {
  it("checks the summary, the list of a kind and the list of a category under a region", () => {
    expect(regionTarget("/areas/tsukuba")).toEqual({ slug: "tsukuba" });
    expect(regionTarget("/areas/tsukuba/events")).toEqual({ slug: "tsukuba", segment: "events" });
    expect(regionTarget("/areas/tsukuba/facilities/library")).toEqual({ slug: "tsukuba", segment: "facilities", category: "library" });
  });

  it("checks the same page when the URL ends with a slash", () => {
    expect(regionTarget("/areas/tsukuba/")).toEqual({ slug: "tsukuba" });
  });

  it("does not check the list of regions, the detail pages or any page outside /areas", () => {
    for (const path of ["/", "/areas", "/events", "/events/0123456789", "/admin/areas/tsukuba", "/search"]) {
      expect(regionTarget(path), path).toBeNull();
    }
  });

  it("does not check malformed region URLs, which are answered with a 404 before anything is looked up", () => {
    expect(regionTarget("/areas/Tsukuba")).toBeNull();
    expect(regionTarget("/areas/tsukuba/cafes")).toBeNull();
    expect(regionTarget("/areas/tsukuba/events/kids/more")).toBeNull();
    expect(regionTarget("/areas/tsukuba/events/Kids")).toBeNull();
  });
});

describe("the categories that have a list under a region", () => {
  it("names each one by the URL segment of its kind and its slug, taking the same categories the region page itself shows", () => {
    expect(
      regionCategoryKeys([
        { kind: "event", category_slug: "kids", category_name: "子ども", count: 2 },
        { kind: "facility", category_slug: "library", category_name: "図書館", count: 1 },
        { kind: "spot", category_slug: "park", category_name: "公園", count: 3 },
        { kind: "workspace", category_slug: "coworking", category_name: "コワーキングスペース", count: 1 },
      ]),
    ).toEqual(["events/kids", "facilities/library", "spots/park", "workspaces/coworking"]);
  });

  it("leaves out records without a category and kinds that have no region list", () => {
    expect(
      regionCategoryKeys([
        { kind: "event", category_slug: null, category_name: null, count: 4 },
        { kind: "organization", category_slug: "npo", category_name: "団体", count: 1 },
      ]),
    ).toEqual([]);
  });
});

describe("whether a region page has a region and a category behind it", () => {
  function gate(
    slugs: () => Promise<string[]>,
    categories: (slug: string) => Promise<string[]> = async () => [],
    clock = { now: 0 },
  ) {
    const exists = createRegionGate({ slugs, categories }, { ttlMs: 1000, failureCooldownMs: 100, now: () => clock.now });
    return { exists, clock };
  }

  it("says yes for the summary and the kind lists of a region that exists, even when the region has nothing to show yet", async () => {
    const categories = vi.fn(async () => []);
    const { exists } = gate(async () => ["tsukuba"], categories);
    expect(await exists({ slug: "tsukuba" })).toBe(true);
    expect(await exists({ slug: "tsukuba", segment: "events" })).toBe(true);
    expect(categories).not.toHaveBeenCalled();
  });

  it("says no for a region that does not exist, so the response can be a real 404 instead of a 200 that says not found", async () => {
    const categories = vi.fn(async () => ["events/kids"]);
    const { exists } = gate(async () => ["tsukuba"], categories);
    expect(await exists({ slug: "zzzz" })).toBe(false);
    expect(await exists({ slug: "zzzz", segment: "events", category: "kids" })).toBe(false);
    expect(categories).not.toHaveBeenCalled();
  });

  it("says yes for a category list only when that category has records of that kind in that region", async () => {
    const { exists } = gate(
      async () => ["tsukuba", "moriya"],
      async (slug) => (slug === "tsukuba" ? ["events/kids", "facilities/library"] : []),
    );
    expect(await exists({ slug: "tsukuba", segment: "events", category: "kids" })).toBe(true);
    expect(await exists({ slug: "tsukuba", segment: "facilities", category: "kids" })).toBe(false);
    expect(await exists({ slug: "moriya", segment: "events", category: "kids" })).toBe(false);
  });

  it("remembers the regions and the categories of each region until the time to live ends, so a visit costs no query", async () => {
    const slugs = vi.fn(async () => ["tsukuba"]);
    const categories = vi.fn(async () => ["events/kids"]);
    const { exists, clock } = gate(slugs, categories);
    await exists({ slug: "tsukuba", segment: "events", category: "kids" });
    clock.now = 999;
    expect(await exists({ slug: "tsukuba", segment: "events", category: "kids" })).toBe(true);
    expect(await exists({ slug: "zzzz" })).toBe(false);
    expect(slugs).toHaveBeenCalledTimes(1);
    expect(categories).toHaveBeenCalledTimes(1);
  });

  it("answers an unknown region or category from what it remembers without asking again, so made-up URLs cost no query, trading a 404 of up to the time to live for a region or category that was just added", async () => {
    const answers = [["tsukuba"], ["tsukuba", "moriya"]];
    const slugs = vi.fn(async () => answers.shift() ?? []);
    const { exists, clock } = gate(slugs);
    expect(await exists({ slug: "moriya" })).toBe(false);
    clock.now = 999;
    expect(await exists({ slug: "moriya" })).toBe(false);
    clock.now = 1000;
    expect(await exists({ slug: "moriya" })).toBe(true);
    expect(slugs).toHaveBeenCalledTimes(2);
  });

  it("lets the page through when the regions cannot be read and nothing is remembered, so an outage never turns existing pages into 404s", async () => {
    const { exists } = gate(async () => {
      throw new Error("timeout");
    });
    expect(await exists({ slug: "tsukuba" })).toBe(true);
    expect(await exists({ slug: "tsukuba", segment: "events", category: "kids" })).toBe(true);
  });

  it("lets a category list through when the categories of an existing region cannot be read", async () => {
    const { exists } = gate(
      async () => ["tsukuba"],
      async () => {
        throw new Error("timeout");
      },
    );
    expect(await exists({ slug: "tsukuba", segment: "events", category: "kids" })).toBe(true);
  });

  it("skips reading for a short while after it failed, so an outage costs one wait for the regions and one for the categories and not a wait per visit, and asks again once that while has passed", async () => {
    const slugs = vi.fn<() => Promise<string[]>>().mockRejectedValueOnce(new Error("timeout")).mockResolvedValue(["tsukuba"]);
    const { exists, clock } = gate(slugs);
    expect(await exists({ slug: "zzzz" })).toBe(true);
    clock.now = 99;
    expect(await exists({ slug: "zzzz" })).toBe(true);
    expect(slugs).toHaveBeenCalledTimes(1);
    clock.now = 100;
    expect(await exists({ slug: "zzzz" })).toBe(false);
    expect(slugs).toHaveBeenCalledTimes(2);
  });

  it("keeps answering from what it remembers after the time to live has ended while reading is failing", async () => {
    const slugs = vi.fn<() => Promise<string[]>>().mockResolvedValueOnce(["tsukuba"]).mockRejectedValue(new Error("timeout"));
    const { exists, clock } = gate(slugs);
    await exists({ slug: "tsukuba" });
    clock.now = 1000;
    expect(await exists({ slug: "tsukuba" })).toBe(true);
    expect(await exists({ slug: "zzzz" })).toBe(false);
    expect(slugs).toHaveBeenCalledTimes(2);
  });
});
