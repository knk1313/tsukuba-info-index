import { describe, expect, it } from "vitest";
import type { EntityDetail } from "../search/repository";
import { eventShareCard, placeShareCard } from "./og-cards";

type Occurrence = NonNullable<EntityDetail["event"]>["occurrences"][number];

const day = (starts_on: string, start_time: string | null = null, end_time: string | null = null, ends_on = starts_on): Occurrence => ({
  starts_on,
  ends_on,
  start_time,
  end_time,
});

const base = {
  public_id: "0123456789",
  status: "published" as const,
  summary: null,
  city: { slug: "tsukuba", name: "つくば市" },
  areas: [],
  last_verified_at: null,
  last_fetched_at: null,
  sources: [],
};

function event(over: Partial<NonNullable<EntityDetail["event"]>> = {}): EntityDetail {
  return {
    ...base,
    kind: "event",
    name: "冬の星空観察会",
    category: { slug: "kids", name: "子ども・親子" },
    place: null,
    event: {
      event_status: "scheduled",
      venue_name: "つくばエキスポセンター",
      address: null,
      is_free: true,
      fee_text: null,
      audiences: [],
      official_url: null,
      application_url: null,
      place_public_id: null,
      place_kind: null,
      occurrences: [day("2027-01-09", "10:00:00", "12:00:00")],
      ...over,
    },
  };
}

function place(over: Partial<NonNullable<EntityDetail["place"]>> = {}, kind: "facility" | "spot" | "workspace" = "spot"): EntityDetail {
  return {
    ...base,
    kind,
    name: "科学万博記念公園",
    category: { slug: "park", name: "公園" },
    event: null,
    place: {
      address: null,
      latitude: null,
      longitude: null,
      hours_text: null,
      closed_days_text: null,
      is_free: null,
      fee_text: null,
      reservation_text: null,
      conditions_text: null,
      access_text: null,
      official_url: null,
      amenities: {},
      ...over,
    },
  };
}

const NOW = new Date("2026-12-28T12:00:00+09:00");

describe("the share image of an event", () => {
  it("shows the date with its weekday and year, the start time, the venue, the city and free admission", () => {
    expect(eventShareCard(event(), NOW)).toEqual({
      kind: "event",
      name: "冬の星空観察会",
      leaf: { kind: "dates", years: "2027年", from: { date: "1/9", weekday: "土", tone: "saturday" }, to: null, more: false, ended: false },
      time: "10:00〜",
      venue: "つくばエキスポセンター",
      city: "つくば市",
      free: true,
      alt: "冬の星空観察会、2027/1/9(土) 10:00〜、つくばエキスポセンター、つくば市、無料",
    });
  });

  it("shows both ends of a range, without the opening hours of one day, as the page does", () => {
    const card = eventShareCard(event({ occurrences: [day("2027-01-08", "09:00:00", "17:00:00", "2027-03-07")] }), NOW);
    expect(card.leaf).toMatchObject({ years: "2027年", from: { date: "1/8", weekday: "金" }, to: { date: "3/7", weekday: "日", tone: "off" } });
    expect(card.time).toBeNull();
    expect(card.alt).toContain("2027/1/8(金)〜3/7(日)");
  });

  it("names both years when a range crosses New Year", () => {
    const card = eventShareCard(event({ occurrences: [day("2026-12-19", null, null, "2027-01-11")] }), NOW);
    expect(card.leaf).toMatchObject({ years: "2026〜2027年", to: { date: "1/11", weekday: "月・祝", tone: "off" } });
  });

  it("shows the next day of an event held on several days and says that there are others", () => {
    const occurrences = [day("2026-12-12", "10:00:00"), day("2027-01-16", "13:30:00"), day("2027-02-13", "10:00:00")];
    const card = eventShareCard(event({ occurrences }), NOW);
    expect(card.leaf).toMatchObject({ from: { date: "1/16" }, more: true });
    expect(card.time).toBe("13:30〜");
    expect(card.alt).toContain("ほかの日もあり");
  });

  it("shows the first and last day of an exhibition split by its closed days, as the title does, and counts only days outside it as others", () => {
    const parts = [day("2027-01-07", "09:30:00", "17:00:00", "2027-01-11"), day("2027-01-13", "09:30:00", "17:00:00", "2027-01-16"), day("2027-01-17", "09:30:00", "12:00:00")];
    const card = eventShareCard(event({ occurrences: parts }), NOW);
    expect(card.leaf).toMatchObject({ from: { date: "1/7" }, to: { date: "1/17" }, more: false });
    expect(card.time).toBeNull();
    expect(card.alt).toContain("2027/1/7(木)〜1/17(日)");
    expect(eventShareCard(event({ occurrences: [...parts, day("2027-02-20", "10:00:00")] }), NOW).leaf).toMatchObject({ to: { date: "1/17" }, more: true });
  });

  it("does not claim other days when the rest are past, or when they are sessions on the same day", () => {
    expect(eventShareCard(event({ occurrences: [day("2026-12-12"), day("2027-01-16")] }), NOW).leaf).toMatchObject({ more: false });
    const sessions = [day("2027-01-16", "10:00:00", "11:00:00"), day("2027-01-16", "14:00:00", "15:00:00")];
    expect(eventShareCard(event({ occurrences: sessions }), NOW).leaf).toMatchObject({ more: false });
  });

  it("keeps the last day and marks it as ended once every day is over", () => {
    const occurrences = [day("2026-12-12", "10:00:00", "12:00:00"), day("2026-12-19", "10:00:00", "12:00:00")];
    const card = eventShareCard(event({ occurrences }), NOW);
    expect(card.leaf).toMatchObject({ from: { date: "12/19" }, ended: true, more: false });
    expect(card.alt).toContain("終了");
  });

  it("goes by the date in Tokyo at the turn of the day", () => {
    const occurrences = [day("2027-01-09")];
    expect(eventShareCard(event({ occurrences }), new Date("2027-01-09T14:59:59Z")).leaf).toMatchObject({ ended: false });
    expect(eventShareCard(event({ occurrences }), new Date("2027-01-09T15:00:00Z")).leaf).toMatchObject({ ended: true });
  });

  it("uses no words that stop being true after the day, because LINE and X keep the image", () => {
    const card = eventShareCard(event({ occurrences: [day("2026-12-28")] }), NOW);
    expect(JSON.stringify(card)).not.toMatch(/開催中|開催前|今日|本日|今週|明日|まもなく/);
  });

  it("puts 中止 where the date was, and drops the time and the fee", () => {
    const card = eventShareCard(event({ event_status: "cancelled" }), NOW);
    expect(card.leaf).toEqual({ kind: "status", lines: ["中止"], tone: "danger" });
    expect(card).toMatchObject({ time: null, free: false, venue: "つくばエキスポセンター" });
    expect(card.alt).toBe("冬の星空観察会、中止、つくばエキスポセンター、つくば市");
  });

  it("words a postponed event as the site does, and drops the time because the old one no longer holds", () => {
    const card = eventShareCard(event({ event_status: "postponed" }), NOW);
    expect(card.leaf).toEqual({ kind: "status", lines: ["日程", "変更"], tone: "warning" });
    expect(card).toMatchObject({ time: null, free: true });
    expect(card.alt).toContain("日程変更");
  });

  it("leaves out what is not known instead of guessing", () => {
    const card = eventShareCard({ ...event({ occurrences: [], venue_name: null, is_free: null }), city: null }, NOW);
    expect(card).toEqual({ kind: "event", name: "冬の星空観察会", leaf: null, time: null, venue: null, city: null, free: false, alt: "冬の星空観察会" });
    expect(eventShareCard(event({ is_free: false }), NOW).free).toBe(false);
  });
});

describe("the share image of a place", () => {
  it("shows the city, the kind and only what the place is known to have, in the order the site lists it", () => {
    const card = placeShareCard(place({ amenities: { parking: "yes", playground: "yes", sandbox: "no", wifi: "unknown" }, is_free: true }), "公園・スポット");
    expect(card).toEqual({
      kind: "place",
      name: "科学万博記念公園",
      caption: "つくば市・公園",
      amenities: ["playground", "parking", "free"],
      alt: "科学万博記念公園、つくば市・公園、遊具、駐車場、無料",
    });
  });

  it("says nothing about a fee or an amenity that is absent or not known", () => {
    expect(placeShareCard(place({ is_free: false, amenities: { parking: "no" } }), "公園・スポット").amenities).toEqual([]);
  });

  it("falls back to the section name without a category, and to that alone without a city", () => {
    expect(placeShareCard({ ...place(), category: null }, "作業場所").caption).toBe("つくば市・作業場所");
    expect(placeShareCard({ ...place(), category: null, city: null }, "作業場所").caption).toBe("作業場所");
  });
});
