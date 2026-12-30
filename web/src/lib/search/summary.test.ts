import { describe, expect, it } from "vitest";
import { headingDate, isListed, isOver, shownOccurrences, toPlaceSummary, wholeRun } from "./mappers";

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

describe("an exhibition whose dates are split by the days it is closed", () => {
  const run = (starts_on: string, ends_on = starts_on) => ({ ...day(starts_on), ends_on, start_time: "09:30:00", end_time: "17:00:00" });
  const exhibition = [run("2027-01-07", "2027-01-11"), run("2027-01-13", "2027-01-16"), { ...run("2027-01-17"), end_time: "12:00:00" }];
  const whole = { startsOn: "2027-01-07", endsOn: "2027-01-17", ended: false };

  it("has its first and last day in the title and the description, so a search result does not say that it ends at the first closing day", () => {
    expect(headingDate(exhibition, "scheduled", NOW)).toEqual(whole);
    expect(wholeRun(exhibition, NOW)).toMatchObject({ starts_on: "2027-01-07", ends_on: "2027-01-17" });
  });

  it("keeps the same dates while it runs, and after it is over", () => {
    for (const today of ["2027-01-12", "2027-01-14", "2027-01-17"]) {
      expect(headingDate(exhibition, "scheduled", new Date(`${today}T08:00:00+09:00`)), today).toEqual(whole);
    }
    expect(headingDate(exhibition, "scheduled", new Date("2027-01-18T08:00:00+09:00"))).toEqual({ ...whole, ended: true });
  });

  it("is joined over one closed day, whatever the order of the dates, and not over two, since a course may be held again after two", () => {
    const first = run("2027-02-01", "2027-02-05");
    const joined = { starts_on: "2027-02-01", ends_on: "2027-02-20" };
    expect(wholeRun([first, run("2027-02-07", "2027-02-20")], NOW)).toMatchObject(joined);
    expect(wholeRun([run("2027-02-07", "2027-02-20"), first], NOW)).toMatchObject(joined);
    expect(wholeRun([first, run("2027-02-08", "2027-02-20")], NOW)).toEqual(first);
  });

  it("takes in the days that stand alone before or after a longer part, as when the day before the last one closes later", () => {
    const parts = [run("2027-01-20"), run("2027-01-21"), run("2027-01-22", "2027-01-24"), run("2027-01-26"), run("2027-01-27")];
    expect(wholeRun(parts, NOW)).toMatchObject({ starts_on: "2027-01-20", ends_on: "2027-01-27" });
  });

  it("is told apart from classes held on single days, whose title keeps the next one with its hours, even on two days in a row", () => {
    const classes = [run("2027-01-15"), run("2027-01-16"), run("2027-01-18")];
    expect(wholeRun(classes, NOW)).toEqual(classes[0]);
    expect(headingDate(classes, "scheduled", NOW)).toEqual({ startsOn: "2027-01-15", endsOn: "2027-01-15", ended: false });
  });

  it("is told apart from a weekend event held again the next week, also when a holiday makes the weekend longer", () => {
    expect(wholeRun([run("2027-01-08", "2027-01-11"), run("2027-01-15", "2027-01-17")], NOW)).toMatchObject({ ends_on: "2027-01-11" });
    expect(wholeRun([run("2027-01-09", "2027-01-10"), run("2027-01-16", "2027-01-17")], NOW)).toMatchObject({ starts_on: "2027-01-09", ends_on: "2027-01-10" });
  });

  it("does not take in a talk on a day of the run as its end", () => {
    expect(wholeRun([run("2027-01-07", "2027-01-20"), run("2027-01-10"), run("2027-01-22", "2027-01-24")], NOW)).toMatchObject({ ends_on: "2027-01-24" });
  });

  it("is nothing when there is no date", () => {
    expect(wholeRun([], NOW)).toBeNull();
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
  const row = (kind: string, ...ends: string[]) => ({ public_id: "a", kind, events: kind === "event" ? [{ event_occurrences: ends.map((ends_on) => ({ ends_on })) }] : [] });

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
