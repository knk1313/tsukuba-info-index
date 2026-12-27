import { describe, expect, it } from "vitest";
import { headingOccurrence, toPlaceSummary } from "./mappers";

const day = (date: string) => ({ starts_on: date, ends_on: date, start_time: null, end_time: null });
const NOW = new Date("2026-12-27T12:00:00+09:00");

describe("the date in an event title", () => {
  it("is the next date still to come", () => {
    expect(headingOccurrence([day("2026-12-20"), day("2027-01-10")], "scheduled", NOW)).toEqual(day("2027-01-10"));
  });

  it("is left out when every date is over, or when the event is cancelled or moved, so a title never invites people to a date that does not hold", () => {
    expect(headingOccurrence([day("2026-12-20")], "scheduled", NOW)).toBeNull();
    for (const status of ["cancelled", "postponed"]) expect(headingOccurrence([day("2027-01-10")], status, NOW), status).toBeNull();
  });
});

describe("the hours on a place card", () => {
  it("keep the source text whole, closing days included, since a card has no row of its own for them", () => {
    const row = {
      public_id: "a", name: "図書館", city_name: null, category_name: null, area_names: null, address: null,
      hours_text: "10:00〜20:00。年末年始休", fee_text: null, is_free: null, amenities: null,
    };
    expect(toPlaceSummary(row, "facility").hoursSummary).toBe("10:00〜20:00。年末年始休");
  });
});
