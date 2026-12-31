import { describe, expect, it, vi } from "vitest";
import { SECTIONS } from "@/site/sections";
import { createDetailGate, detailTarget } from "./detail-gate";

describe("which requests are checked against the public records", () => {
  it("checks the detail page of an event, a facility, a spot and every other kind the site has, naming the kind the page shows", () => {
    expect(detailTarget("/events/0123456789")).toEqual({ kind: "event", id: "0123456789" });
    expect(detailTarget("/facilities/a272fb76a7")).toEqual({ kind: "facility", id: "a272fb76a7" });
    expect(detailTarget("/spots/a272fb76a7")).toEqual({ kind: "spot", id: "a272fb76a7" });
    for (const [section, kind] of Object.entries(SECTIONS)) expect(detailTarget(`/${section}/a272fb76a7`)).toEqual({ kind, id: "a272fb76a7" });
  });

  it("checks the same page when the URL ends with a slash", () => {
    expect(detailTarget("/events/0123456789/")).toEqual({ kind: "event", id: "0123456789" });
  });

  it("does not check list pages, pages with a fixed name beside the details, region pages, the admin pages or the top page, which need no record of their own", () => {
    for (const path of ["/", "/events", "/facilities", "/spots", "/workspaces", "/seasons/a272fb76a7", "/areas/yokohama-naka", "/facilities/all", "/spots/map", "/admin/entities/a272fb76a7", "/search"]) {
      expect(detailTarget(path), path).toBeNull();
    }
  });

  it("does not check the share images under a detail page, which answer for a missing record themselves", () => {
    expect(detailTarget("/events/0123456789/opengraph-image-b3udfe")).toBeNull();
    expect(detailTarget("/spots/a272fb76a7/twitter-image")).toBeNull();
  });

  it("does not check malformed ids, which are answered with a 404 before any record is looked up", () => {
    expect(detailTarget("/events/doesnotexist")).toBeNull();
    expect(detailTarget("/events/ABCDEF1234")).toBeNull();
  });
});

describe("whether a detail page has a public record behind it", () => {
  const event = { kind: "event", id: "0123456789" } as const;

  function gate(lookup: (id: string) => Promise<string | null>, clock = { now: 0 }) {
    return { exists: createDetailGate(lookup, { ttlMs: 1000, failureCooldownMs: 100, now: () => clock.now }), clock };
  }

  it("says yes when the record is public and of the kind the page shows", async () => {
    const { exists } = gate(async () => "event");
    expect(await exists(event)).toBe(true);
  });

  it("says no when there is no public record, so the response can be a real 404 instead of a 200 that says not found", async () => {
    const { exists } = gate(async () => null);
    expect(await exists(event)).toBe(false);
  });

  it("says no when the record is of another kind, since a facility has no page under /events", async () => {
    const { exists } = gate(async () => "facility");
    expect(await exists(event)).toBe(false);
  });

  it("remembers a found record until the time to live ends, so a visit to a page that exists costs no query", async () => {
    const lookup = vi.fn(async () => "event");
    const { exists, clock } = gate(lookup);
    await exists(event);
    clock.now = 999;
    expect(await exists(event)).toBe(true);
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it("remembers the kind too, so a remembered facility is still refused under /events without a query", async () => {
    const lookup = vi.fn(async () => "facility");
    const { exists } = gate(lookup);
    expect(await exists({ kind: "facility", id: event.id })).toBe(true);
    expect(await exists(event)).toBe(false);
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it("asks again once the time to live has ended, and until then keeps letting through a record that was just unpublished, trading a short 200 for fewer queries", async () => {
    const answers: (string | null)[] = ["event", null];
    const lookup = vi.fn(async () => answers.shift() ?? null);
    const { exists, clock } = gate(lookup);
    expect(await exists(event)).toBe(true);
    clock.now = 999;
    expect(await exists(event)).toBe(true);
    clock.now = 1000;
    expect(await exists(event)).toBe(false);
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it("does not remember a missing record, so a record published a moment later is shown on the next visit and unknown ids cannot fill the memory", async () => {
    const answers: (string | null)[] = [null, "event"];
    const lookup = vi.fn(async () => answers.shift() ?? null);
    const { exists } = gate(lookup);
    expect(await exists(event)).toBe(false);
    expect(await exists(event)).toBe(true);
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it("lets the page through when the lookup fails, so an outage of the lookup never turns existing pages into 404s", async () => {
    const { exists } = gate(async () => {
      throw new Error("timeout");
    });
    expect(await exists(event)).toBe(true);
  });

  it("skips the lookup for a short while after it failed and lets pages through, so an outage costs one wait and not one wait per visit", async () => {
    const lookup = vi.fn<(id: string) => Promise<string | null>>().mockRejectedValue(new Error("timeout"));
    const { exists, clock } = gate(lookup);
    await exists(event);
    clock.now = 99;
    expect(await exists(event)).toBe(true);
    expect(await exists({ kind: "spot", id: "a272fb76a7" })).toBe(true);
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it("asks again once that while has passed, and does not remember the answer given during the failure", async () => {
    const lookup = vi
      .fn<(id: string) => Promise<string | null>>()
      .mockRejectedValueOnce(new Error("timeout"))
      .mockResolvedValueOnce(null);
    const { exists, clock } = gate(lookup);
    expect(await exists(event)).toBe(true);
    clock.now = 100;
    expect(await exists(event)).toBe(false);
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it("keeps answering from a record whose time to live has ended while the lookup is failing, so a known facility is still refused under /events", async () => {
    const lookup = vi
      .fn<(id: string) => Promise<string | null>>()
      .mockResolvedValueOnce("event")
      .mockRejectedValue(new Error("timeout"));
    const { exists, clock } = gate(lookup);
    await exists(event);
    clock.now = 1000;
    expect(await exists(event)).toBe(true);
    expect(await exists({ kind: "facility", id: event.id })).toBe(false);
    expect(lookup).toHaveBeenCalledTimes(2);
  });
});
