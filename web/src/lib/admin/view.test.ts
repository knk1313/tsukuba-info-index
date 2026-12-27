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

  it.each([
    ["not found in source", "取り込み元で見つからない"],
    ["found in source again", "取り込み元でまた見つかった"],
    ["event ended", "イベントの終了"],
    ["event has new dates", "新しい開催日が入った"],
  ])("explains the status change the pipeline records as '%s' in Japanese", (reason, label) => {
    const row = { id: "r1", actor: "system", reason, created_at: "2026-12-23T00:00:00Z", changes: {} };
    expect(toRevision(row).reason).toBe(label);
  });

  it.each([
    ["classified by name", "名前からの分類"],
    ["classified by audience", "対象者からの分類"],
    ["located by address", "住所からの位置"],
  ])("explains the category the pipeline records as '%s' in Japanese", (reason, label) => {
    const row = { id: "r1", actor: "rule", reason, created_at: "2026-12-25T00:00:00Z", changes: {} };
    expect(toRevision(row).reason).toBe(label);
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

describe("changes made by one ingestion job", () => {
  const revision = (id: string, reason: string, at: string, name = "公園", changes = {}) => ({
    id, actor: "open_data", reason, created_at: at, changes, entity: { public_id: `p${id}`, kind: "spot", name, status: "published" },
  });

  it("splits a job's revisions into entities it created and entities whose source values changed", async () => {
    const { summarizeJobChanges } = await import("./view");
    const result = summarizeJobChanges([
      revision("1", "created", "2026-12-10T00:00:01Z", "新しい公園"),
      revision("2", "source changed", "2026-12-10T00:00:02Z", "変わった公園", { hours_text: { before: "9時", after: "10時" } }),
    ]);
    expect(result.created.map((r) => r.name)).toEqual(["新しい公園"]);
    expect(result.changed.map((r) => r.target)).toEqual(["変わった公園"]);
    expect(result.changed[0].revision.changes).toEqual([{ field: "利用時間", before: "9時", after: "10時" }]);
  });

  it("links each entity to its admin page and keeps its kind and status for the list", async () => {
    const { summarizeJobChanges } = await import("./view");
    const [created] = summarizeJobChanges([revision("1", "created", "2026-12-10T00:00:01Z")]).created;
    expect(created).toMatchObject({ href: "/admin/entities/p1", kind: "公園・スポット", status: "公開" });
  });

  it("lists changes newest first and ignores revisions that are neither, such as human edits", async () => {
    const { summarizeJobChanges } = await import("./view");
    const result = summarizeJobChanges([
      revision("1", "source changed", "2026-12-10T00:00:01Z", "前"),
      revision("2", "source changed", "2026-12-10T00:00:03Z", "後"),
      revision("3", "edited by admin", "2026-12-10T00:00:02Z", "手"),
    ]);
    expect(result.changed.map((r) => r.target)).toEqual(["後", "前"]);
    expect(result.created).toEqual([]);
  });
});

describe("labels in admin tables", () => {
  it("writes fetch intervals in Japanese", async () => {
    const { intervalLabel } = await import("./view");
    expect(intervalLabel("7 days")).toBe("7日");
    expect(intervalLabel("1 day")).toBe("1日");
    expect(intervalLabel("12:00:00")).toBe("12時間");
    expect(intervalLabel("00:30:00")).toBe("30分");
    expect(intervalLabel("1 day 06:00:00")).toBe("1日6時間");
  });

  it("shows a license without the note in brackets", async () => {
    const { licenseLabel } = await import("./view");
    expect(licenseLabel("公式サイト（事実とリンクだけを使う）")).toBe("公式サイト");
    expect(licenseLabel("CC BY 4.0")).toBe("CC BY 4.0");
  });

  it("shortens a link title to ten characters and marks the cut with an ellipsis", async () => {
    const { linkLabel } = await import("./view");
    expect(linkLabel("守谷市ホームページ「イベントカレンダー」")).toBe("守谷市ホームページ「…");
    expect(linkLabel("土浦市「公共施設一覧」")).toBe("土浦市「公共施設一覧」".slice(0, 10) + "…");
    expect(linkLabel("短い名前")).toBe("短い名前");
    expect(linkLabel("ちょうど十文字の名前だ")).toBe("ちょうど十文字の名前…");
  });
});

describe("summary filter on the data list", () => {
  it("reads with and without from the query string and ignores anything else", async () => {
    const { parseSummaryFilter } = await import("./view");
    expect(parseSummaryFilter("with")).toBe("with");
    expect(parseSummaryFilter("without")).toBe("without");
    expect(parseSummaryFilter("")).toBeUndefined();
    expect(parseSummaryFilter("yes")).toBeUndefined();
  });

  it("offers all, with and without as choices in that order", async () => {
    const { SUMMARY_FILTER_OPTIONS } = await import("./view");
    expect(SUMMARY_FILTER_OPTIONS).toEqual([
      { value: "", label: "すべて" },
      { value: "with", label: "あり" },
      { value: "without", label: "なし" },
    ]);
  });
});
