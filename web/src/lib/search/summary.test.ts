import { describe, expect, it } from "vitest";
import { headingDate, isListed, isOver, shownOccurrences, toPlaceSummary } from "./mappers";

const day = (date: string) => ({ starts_on: date, ends_on: date, start_time: null, end_time: null });
const NOW = new Date("2026-12-27T12:00:00+09:00");

describe("the date in an event title", () => {
  it("is the next date still to come", () => {
    expect(headingDate([day("2026-12-20"), day("2027-01-10")], "scheduled", NOW)).toEqual({ startsOn: "2027-01-10", endsOn: "2027-01-10", ended: false });
  });

  it("is the last day, marked as over, when every date has passed, so a search result does not look like an event still to come", () => {
    expect(headingDate([day("2026-12-13"), day("2026-12-20")], "scheduled", NOW)).toEqual({ startsOn: "2026-12-20", endsOn: "2026-12-20", ended: true });
  });

  it("is left out when the event has no date, or is cancelled or moved, so a title never states a date that does not hold", () => {
    expect(headingDate([], "scheduled", NOW)).toBeNull();
    for (const status of ["cancelled", "postponed"]) expect(headingDate([day("2027-01-10")], status, NOW), status).toBeNull();
  });
});

describe("the dates listed on an event page", () => {
  const days = Array.from({ length: 12 }, (_, i) => day(`2026-12-${String(i + 1).padStart(2, "0")}`));

  it("are the first ten still to come, and how many more there are", () => {
    expect(shownOccurrences(days, new Date("2026-12-02T12:00:00+09:00"))).toEqual({ shown: days.slice(1, 11), extra: 1, main: days[1] });
  });

  it("are the last ten once all have passed, since the day it ended says more than the day it began", () => {
    expect(shownOccurrences(days, NOW)).toEqual({ shown: days.slice(2), extra: 0, main: days[11] });
  });

  it("take the day that ended last as the main one, not the day that started last, since a long run can outlast a single talk", () => {
    const run = { ...day("2026-12-01"), ends_on: "2026-12-25" };
    expect(shownOccurrences([run, day("2026-12-10")], NOW).main).toEqual(run);
    expect(headingDate([run, day("2026-12-10")], "scheduled", NOW)?.endsOn).toBe("2026-12-25");
  });

  it("name no main day when there is no date at all", () => {
    expect(shownOccurrences([], NOW)).toEqual({ shown: [], extra: 0, main: null });
  });
});

describe("whether an event is over", () => {
  const session = { ...day("2026-12-27"), start_time: "10:00:00", end_time: "11:30:00" };

  it("follows the end time on the last day, so the title and the page change together", () => {
    expect(isOver([session], NOW)).toBe(true);
    expect(headingDate([session], "scheduled", NOW)?.ended).toBe(true);
    expect(isOver([session], new Date("2026-12-27T11:00:00+09:00"))).toBe(false);
  });

  it("lasts to the end of the day when no end time is known, and never holds for an event without a date", () => {
    expect(isOver([day("2026-12-27")], NOW)).toBe(false);
    expect(isOver([], NOW)).toBe(false);
  });
});

describe("the events listed in the sitemap and built ahead of time", () => {
  const row = (kind: string, ...ends: string[]) => ({ public_id: "a", kind, last_verified_at: null, events: kind === "event" ? [{ event_occurrences: ends.map((ends_on) => ({ ends_on })) }] : [] });

  it("leave out events that are over, whose pages stay only for people who already look for them", () => {
    expect(isListed(row("event", "2026-12-20"), NOW)).toBe(false);
    expect(isListed(row("event", "2026-12-20", "2026-12-27"), NOW)).toBe(true);
  });

  it("keep places and events without a date", () => {
    expect(isListed(row("facility"), NOW)).toBe(true);
    expect(isListed(row("event"), NOW)).toBe(true);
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
