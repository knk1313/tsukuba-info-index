import { describe, expect, it } from "vitest";
import { getEventStatus } from "@/components";
import { formatEventSchedule } from "@/components/format";
import { currentOccurrences, distanceLabel, eventFee, eventSchedule, eventStatus, orderedAmenities, placeAmenities, toPlaceSummary, toSources, type PlaceRow } from "./mappers";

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

  it("ends on the next day when the end time is earlier than the start time", () => {
    expect(eventSchedule("2026-12-31", "2026-12-31", "19:00:00", "00:00:00")).toEqual({
      kind: "timed",
      start: "2026-12-31T19:00:00+09:00",
      end: "2027-01-01T00:00:00+09:00",
    });
  });

  it("shows only the date when no time is written, since the source not stating a time does not mean the event runs all day", () => {
    const schedule = eventSchedule("2026-12-20", "2026-12-20", null, null);
    expect(formatEventSchedule(schedule)).toBe("2026/12/20(日)");
    expect(getEventStatus({ schedule }, "2026-12-19T23:59:00+09:00")).toBe("upcoming");
    expect(getEventStatus({ schedule }, "2026-12-20T20:00:00+09:00")).toBe("ongoing");
    expect(getEventStatus({ schedule }, "2026-12-21T00:00:00+09:00")).toBe("ended");
  });
});

describe("current occurrences", () => {
  const on = (day: string, start: string | null, end: string | null, last = day) => ({ starts_on: day, ends_on: last, start_time: start, end_time: end });
  const now = new Date("2026-12-22T15:00:00+09:00");
  const morning = on("2026-12-22", "10:00:00", "11:00:00");
  const later = on("2026-12-27", "10:00:00", "11:00:00");

  it("leaves out a session that ended earlier today when a later one exists, as the list does", () => {
    expect(currentOccurrences([morning, later], now)).toEqual([later]);
  });

  it("still shows the session of today when it was the last one", () => {
    expect(currentOccurrences([on("2026-12-01", null, null), morning], now)).toEqual([morning]);
  });

  it("keeps sessions with no end time, over midnight, or over several days until their last day is over", () => {
    const open = [on("2026-12-22", "10:00:00", null), on("2026-12-22", "14:00:00", "00:00:00"), on("2026-12-20", "09:00:00", "12:00:00", "2026-12-22"), on("2026-12-22", null, "12:00:00")];
    expect(currentOccurrences(open, now)).toEqual(open);
  });

  it("returns nothing when every day has passed", () => {
    expect(currentOccurrences([on("2026-12-01", null, null)], now)).toEqual([]);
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
      { key: "wifi", value: "yes" },
      { key: "food", value: "no" },
      { key: "free", value: "yes" },
    ]);
  });

  it("leaves out amenities the source does not state, so cards never show 不明", () => {
    expect(placeAmenities({ parking: "unknown", wifi: "unknown", food_allowed: "yes" }, null)).toEqual([{ key: "food", value: "yes" }]);
  });

  it("puts play equipment and the sandbox first, whatever order the database returns, since families choose a park by them", () => {
    expect(placeAmenities({ parking: "yes", sandbox: "yes", playground: "yes" }, null).map((a) => a.key)).toEqual(["playground", "sandbox", "parking"]);
  });

  it("leaves out free entry when the fee is unknown", () => {
    expect(placeAmenities({}, null)).toEqual([]);
  });

  it("starts the detail page of a park or a facility with what children play on, then the fee and the parking, and that of a work space with Wi-Fi and power", () => {
    const all = { wifi: "yes", power: "no", parking: "yes", food_allowed: "yes", private_room: "no", playground: "yes", sandbox: "yes" };
    const keys = (kind: "facility" | "spot" | "workspace") => orderedAmenities(kind, all, true).map((a) => a.key);
    expect(keys("spot")).toEqual(["playground", "sandbox", "free", "parking", "wifi", "power", "food", "privateRoom"]);
    expect(keys("facility")).toEqual(keys("spot"));
    expect(keys("workspace")).toEqual(["wifi", "power", "food", "privateRoom", "parking", "free", "playground", "sandbox"]);
  });

  it("orders the same amenities the card lists, so meeting rooms and values that are not known stay out of the detail page too", () => {
    expect(orderedAmenities("workspace", { meeting_room: "yes", free_entry: "yes", parking: "unknown", wifi: "yes" }, null)).toEqual([{ key: "wifi", value: "yes" }]);
    expect(orderedAmenities("spot", null, null)).toEqual([]);
  });
});

describe("distance to a nearby place", () => {
  it("rounds to 100 metres, since the points are the middle of a lot and not the entrance", () => {
    expect(distanceLabel(0)).toBe("約100m以内");
    expect(distanceLabel(149)).toBe("約100m以内");
    expect(distanceLabel(151)).toBe("約200m");
    expect(distanceLabel(949)).toBe("約900m");
  });

  it("changes to kilometres from 1km", () => {
    expect(distanceLabel(951)).toBe("約1.0km");
    expect(distanceLabel(1949)).toBe("約1.9km");
  });
});

describe("sources", () => {
  const row = (name: string, license: string | null, attribution: string | null) => ({
    name, url: "https://example.com", retrieved_at: "2026-12-09T00:00:00Z", license, attribution,
  });

  it("names open data by its dataset and states CC BY and the modification in one license link, as CC BY 4.0 requires", () => {
    expect(toSources([row("土浦市", "CC BY 4.0", "土浦市「公共施設一覧」（CC BY 4.0）を加工して作成")])).toEqual([
      {
        name: "土浦市「公共施設一覧」",
        url: "https://example.com",
        retrievedAt: null,
        license: "CC BY 4.0を加工",
        licenseUrl: "https://creativecommons.org/licenses/by/4.0/deed.ja",
      },
    ]);
  });

  it("drops the license note from the dataset name however it is written", () => {
    const names = toSources([
      row("阿見町", "CC BY 4.0", "阿見町「公共施設一覧」（茨城オープンデータポータル、CC BY 4.0）を加工して作成"),
      row("守谷市", "CC BY 4.0", "守谷市「公園一覧」（CC BY）を加工して作成"),
    ]).map((source) => source.name);
    expect(names).toEqual(["阿見町「公共施設一覧」", "守谷市「公園一覧」"]);
  });

  it("shows official sites by name only, keeping the internal usage policy off the page", () => {
    expect(toSources([row("守谷市", "公式サイト（事実とリンクだけを使う）", "守谷市ホームページ「イベントカレンダー」")])).toEqual([
      { name: "守谷市ホームページ「イベントカレンダー」", url: "https://example.com", retrievedAt: null, license: null, licenseUrl: null },
    ]);
  });

  it("leaves out the retrieval time, since the page already shows when it was last checked", () => {
    expect(toSources([row("土浦市", null, null)])[0].retrievedAt).toBeNull();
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
