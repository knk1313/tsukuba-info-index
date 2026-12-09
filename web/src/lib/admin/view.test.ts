import { describe, expect, it } from "vitest";
import { buildReviewItems, displayValue, provenanceOf, toRevision } from "./view";

describe("provenance", () => {
  it("maps database origins to the badge kinds", () => {
    expect([provenanceOf("ai"), provenanceOf("rule"), provenanceOf("open_data"), provenanceOf("human")]).toEqual([
      "ai",
      "auto",
      "opendata",
      "human",
    ]);
    expect(provenanceOf(undefined)).toBe("system");
  });
});

describe("display values", () => {
  it("shows occurrences one per line in the edit-form format", () => {
    expect(
      displayValue("occurrences", [{ starts_on: "2026-12-20", ends_on: "2026-12-20", start_time: "10:00:00", end_time: null }]),
    ).toBe("2026-12-20 10:00");
  });

  it("names amenity states in Japanese", () => {
    expect(displayValue("amenities", { wifi: "yes", parking: "unknown" })).toBe("Wi-Fi：あり、駐車場：不明");
  });

  it("treats empty values as missing", () => {
    expect([displayValue("fee_text", ""), displayValue("audiences", []), displayValue("amenities", {})]).toEqual([null, null, null]);
  });
});

describe("labels for stored codes", () => {
  it("shows city names, event status and several occurrences on one line", () => {
    expect(displayValue("city_slug", "moriya", { city_slug: { moriya: "守谷市" } })).toBe("守谷市");
    expect(displayValue("event_status", "unknown")).toBe("不明");
    expect(
      displayValue("occurrences", [
        { starts_on: "2027-01-30", ends_on: "2027-01-30", start_time: null, end_time: null },
        { starts_on: "2027-03-13", ends_on: "2027-03-13", start_time: null, end_time: null },
      ]),
    ).toBe("2027-01-30、2027-03-13");
  });
});

describe("review items", () => {
  const base = {
    kind: "event" as const,
    snapshot: { name: "冬祭り", city_slug: "moriya", venue_name: "会場A", occurrences: [] },
    origins: { name: { by: "ai" }, venue_name: { by: "ai" } },
  };

  it("compares the stored value with the extracted value and its evidence", () => {
    const items = buildReviewItems({
      ...base,
      extraction: {
        method: "ai",
        output: { name: "冬祭り", city_slug: "moriya", venue_name: "会場B", occurrences: [], flags: ["evidence_mismatch:fee_text"], fee_text: null },
        evidence: { name: "冬祭り", venue_name: "会場 会場B" },
        documentUrl: "https://example.com/e",
      },
    });
    const venue = items.find((i) => i.key === "venue_name");
    expect(venue).toMatchObject({ current: "会場A", incoming: "会場B", source: "ai", evidence: "会場 会場B", evidenceFound: true });
  });

  it("marks a required field that is empty and keeps it in the list", () => {
    const items = buildReviewItems({ ...base, extraction: null });
    expect(items.find((i) => i.key === "occurrences")).toMatchObject({ current: null, required: true });
  });

  it("marks an AI field whose evidence was not found on the page", () => {
    const items = buildReviewItems({
      ...base,
      snapshot: { ...base.snapshot, fee_text: null },
      extraction: { method: "ai", output: { fee_text: null, flags: ["evidence_mismatch:fee_text"] }, evidence: {}, documentUrl: null },
    });
    expect(items.find((i) => i.key === "fee_text")).toBeUndefined();
    const withValue = buildReviewItems({
      ...base,
      extraction: { method: "ai", output: { venue_name: "会場C", flags: ["evidence_mismatch:venue_name"] }, evidence: {}, documentUrl: null },
    });
    expect(withValue.find((i) => i.key === "venue_name")?.evidenceFound).toBe(false);
  });

  it("does not claim evidence checks for rule-based imports", () => {
    const items = buildReviewItems({
      ...base,
      origins: { name: { by: "rule" } },
      extraction: { method: "rule", output: { name: "冬祭り" }, evidence: {}, documentUrl: null },
    });
    expect(items.find((i) => i.key === "name")).toMatchObject({ source: "auto", evidenceFound: null });
  });
});

describe("revisions", () => {
  it("labels fields and reasons in Japanese and keeps before and after", () => {
    expect(
      toRevision({
        id: "r1",
        actor: "human",
        reason: "corrected during review",
        created_at: "2026-12-09T00:00:00Z",
        changes: { venue_name: { before: "会場A", after: "会場B" } },
      }),
    ).toEqual({
      id: "r1",
      at: "2026-12-09T00:00:00Z",
      actor: "human",
      reason: "確認での修正",
      changes: [{ field: "会場", before: "会場A", after: "会場B" }],
    });
  });
});

describe("evidence checks only for values the AI quoted", () => {
  const extraction = (output: Record<string, unknown>) => ({ method: "ai", output, evidence: {}, documentUrl: null });
  const base = { kind: "event" as const, snapshot: { name: "冬祭り", city_slug: "moriya", event_status: "scheduled" }, origins: {} };

  it("does not flag the municipality, which comes from the source and not from the page", () => {
    const items = buildReviewItems({ ...base, extraction: extraction({ name: "冬祭り", city_slug: "moriya", event_status: "scheduled" }) });
    expect(items.find((i) => i.key === "city_slug")?.evidenceFound).toBeNull();
  });

  it("does not flag a scheduled status but does check a cancellation", () => {
    const scheduled = buildReviewItems({ ...base, extraction: extraction({ event_status: "scheduled" }) });
    expect(scheduled.find((i) => i.key === "event_status")?.evidenceFound).toBeNull();
    const cancelled = buildReviewItems({ ...base, extraction: extraction({ event_status: "cancelled" }) });
    expect(cancelled.find((i) => i.key === "event_status")?.evidenceFound).toBe(false);
  });
});

describe("bulk approval", () => {
  it("leaves duplicates, important changes, evidence mismatches and missing required values for one-by-one review", async () => {
    const { bulkApprovable } = await import("./view");
    expect(["new", "stale"].map(bulkApprovable)).toEqual([true, true]);
    expect(["duplicate", "important_change", "evidence_mismatch", "missing_required"].map(bulkApprovable)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});
