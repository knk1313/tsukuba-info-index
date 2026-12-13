import { describe, expect, it } from "vitest";
import { changesFromForm, formatOccurrences, parseOccurrences } from "./changes";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

describe("occurrence lines", () => {
  it("reads single days, periods and times", () => {
    expect(parseOccurrences("2026-12-20 10:00-12:00\n2027-01-05〜2027-01-07\n2027-02-01 9:30")).toEqual({
      occurrences: [
        { starts_on: "2026-12-20", ends_on: "2026-12-20", start_time: "10:00:00", end_time: "12:00:00" },
        { starts_on: "2027-01-05", ends_on: "2027-01-07", start_time: null, end_time: null },
        { starts_on: "2027-02-01", ends_on: "2027-02-01", start_time: "09:30:00", end_time: null },
      ],
      errors: [],
    });
  });

  it("reports lines it cannot read instead of guessing", () => {
    expect(parseOccurrences("12月20日\n2026-02-30\n2027-01-07〜2027-01-05").errors).toEqual([
      "1行目「12月20日」を日付として読めません",
      "2行目「2026-02-30」を日付として読めません",
      "3行目の終わりの日が始まりの日より前です",
    ]);
  });

  it("round-trips with the edit form", () => {
    const text = "2026-12-20 10:00-12:00\n2027-01-05〜2027-01-07";
    expect(formatOccurrences(parseOccurrences(text).occurrences)).toBe(text);
  });
});

describe("changes from the edit form", () => {
  const before = { name: "冬祭り", venue_name: "AIが読んだ会場", fee_text: null, is_free: null, audiences: [], occurrences: [] };

  it("returns only the fields that changed", () => {
    const result = changesFromForm("event", form({ name: "冬祭り", venue_name: "中央公民館", fee_text: "" }), before);
    expect(result).toEqual({ changes: { venue_name: "中央公民館" }, errors: [] });
  });

  it("clears a value when the field is emptied", () => {
    const result = changesFromForm("event", form({ venue_name: "" }), before);
    expect(result.changes).toEqual({ venue_name: null });
  });

  it("refuses to empty the name", () => {
    expect(changesFromForm("event", form({ name: " " }), before).errors).toEqual(["名称は空にできません"]);
  });

  it("refuses URLs that are not http or https", () => {
    const result = changesFromForm("event", form({ official_url: "javascript:alert(1)" }), before);
    expect(result.changes).toEqual({});
    expect(result.errors).toHaveLength(1);
  });

  it("keeps unknown free entry distinct from not free", () => {
    expect(changesFromForm("event", form({ is_free: "" }), before).changes).toEqual({});
    expect(changesFromForm("event", form({ is_free: "false" }), before).changes).toEqual({ is_free: false });
  });

  it("sends only amenities whose state changed, treating missing ones as unknown", () => {
    const result = changesFromForm(
      "facility",
      form({ "amenity.wifi": "yes", "amenity.power": "unknown", "amenity.parking": "no" }),
      { name: "図書館", amenities: { parking: "no" } },
    );
    expect(result.changes).toEqual({ amenities: { wifi: "yes" } });
  });

  it("always sends latitude and longitude together", () => {
    const result = changesFromForm("facility", form({ latitude: "36.08", longitude: "140.2" }), {
      name: "図書館",
      latitude: 36.0,
      longitude: 140.2,
    });
    expect(result.changes).toEqual({ latitude: 36.08, longitude: 140.2 });
  });

  describe("dates", () => {
    const stored = {
      name: "冬祭り",
      occurrences: [
        { ends_on: "2026-12-20", end_time: "12:00:00", starts_on: "2026-12-20", start_time: "10:00:00" },
        { ends_on: "2027-01-07", end_time: null, starts_on: "2027-01-05", start_time: null },
      ],
    };

    it("does not report dates that were not edited even though the stored ones come back with keys in another order", () => {
      const text = "2026-12-20 10:00-12:00\n2027-01-05〜2027-01-07";
      expect(changesFromForm("event", form({ name: "冬祭り", occurrences: text }), stored)).toEqual({
        changes: {},
        errors: [],
      });
    });

    it("does not report dates whose lines were only reordered", () => {
      const text = "2027-01-05〜2027-01-07\n2026-12-20 10:00-12:00";
      expect(changesFromForm("event", form({ occurrences: text }), stored).changes).toEqual({});
    });

    it("reports all the dates when one of them changed", () => {
      const text = "2026-12-20 10:00-12:30\n2027-01-05〜2027-01-07";
      expect(changesFromForm("event", form({ occurrences: text }), stored).changes).toEqual({
        occurrences: [
          { starts_on: "2026-12-20", ends_on: "2026-12-20", start_time: "10:00:00", end_time: "12:30:00" },
          { starts_on: "2027-01-05", ends_on: "2027-01-07", start_time: null, end_time: null },
        ],
      });
    });

    it("reports dates added to an event that had none", () => {
      expect(changesFromForm("event", form({ occurrences: "2026-12-20" }), before).changes).toEqual({
        occurrences: [{ starts_on: "2026-12-20", ends_on: "2026-12-20", start_time: null, end_time: null }],
      });
    });

    it("reports removing every date", () => {
      expect(changesFromForm("event", form({ occurrences: "" }), stored).changes).toEqual({ occurrences: [] });
    });
  });

  it("reads audiences one per line", () => {
    expect(changesFromForm("event", form({ audiences: "小学生\n\n保護者 " }), before).changes).toEqual({
      audiences: ["小学生", "保護者"],
    });
  });
});
