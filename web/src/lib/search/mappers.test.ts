import { describe, expect, it } from "vitest";
import { eventFee, eventSchedule, eventStatus, placeAmenities, toPlaceSummary, toSources, type PlaceRow } from "./mappers";

describe("event schedule", () => {
  it("uses a timed schedule in Japan time when a one-day event has a start time", () => {
    expect(eventSchedule("2026-12-20", "2026-12-20", "10:00:00", "12:00:00")).toEqual({
      kind: "timed",
      start: "2026-12-20T10:00:00+09:00",
      end: "2026-12-20T12:00:00+09:00",
    });
  });

  it("uses a period for multi-day events even when a time is known", () => {
    expect(eventSchedule("2026-12-11", "2026-12-12", "09:00:00", null)).toEqual({ kind: "period", start: "2026-12-11", end: "2026-12-12" });
  });

  it("uses an all-day date when no time is written", () => {
    expect(eventSchedule("2026-12-20", "2026-12-20", null, null)).toEqual({ kind: "allDay", date: "2026-12-20" });
  });
});

describe("event fee", () => {
  it("does not guess a fee when it is unknown", () => {
    expect(eventFee(null, "要問い合わせ")).toBeNull();
  });

  it("keeps the written fee as a note without inventing an amount", () => {
    expect(eventFee(false, "500円")).toEqual({ kind: "paid", amount: null, note: "500円" });
  });

  it("maps postponed events to the rescheduled badge", () => {
    expect(eventStatus("postponed")).toBe("rescheduled");
    expect(eventStatus("unknown")).toBe("scheduled");
  });
});

describe("place amenities", () => {
  it("maps database amenities to card keys and adds free entry from the fee", () => {
    expect(placeAmenities({ food_allowed: "no", wifi: "yes", meeting_room: "yes" }, true)).toEqual([
      { key: "food", value: "no" },
      { key: "wifi", value: "yes" },
      { key: "free", value: "yes" },
    ]);
  });

  it("leaves out amenities the source does not state, so cards never show 不明", () => {
    expect(placeAmenities({ parking: "unknown", wifi: "unknown", food_allowed: "yes" }, null)).toEqual([{ key: "food", value: "yes" }]);
  });

  it("leaves out free entry when the fee is unknown", () => {
    expect(placeAmenities({}, null)).toEqual([]);
  });
});

describe("sources", () => {
  it("shows the attribution text required by the license and links CC BY", () => {
    expect(
      toSources([{ name: "土浦市", url: "https://example.com", retrieved_at: "2026-12-09T00:00:00Z", license: "CC BY 4.0", attribution: "土浦市「公共施設一覧」（CC BY 4.0）を加工して作成" }]),
    ).toEqual([
      {
        name: "土浦市「公共施設一覧」（CC BY 4.0）を加工して作成",
        url: "https://example.com",
        retrievedAt: "2026-12-09T00:00:00Z",
        license: "CC BY 4.0",
        licenseUrl: "https://creativecommons.org/licenses/by/4.0/deed.ja",
      },
    ]);
  });
});

describe("place summary", () => {
  const row: PlaceRow = {
    public_id: "p1", name: "広場", city_name: "阿見町", category_name: "観光スポット", area_names: [], address: null,
    hours_text: null, fee_text: null, is_free: true, amenities: {}, last_verified_at: null, source_names: [], total_count: 1,
  };

  it("shows free entry as the fee when no fee text is written", () => {
    expect(toPlaceSummary(row, "spot").feeSummary).toBe("無料");
  });

  it("leaves the fee unknown when neither text nor free entry is known", () => {
    expect(toPlaceSummary({ ...row, is_free: null }, "spot").feeSummary).toBeNull();
  });

  it("links spots to the spot pages", () => {
    expect(toPlaceSummary(row, "spot").href).toBe("/spots/p1");
  });
});
