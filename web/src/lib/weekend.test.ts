import { describe, expect, it } from "vitest";
import { calendarDays, type CalendarEvent } from "./calendar";
import { WEEKEND_ROWS, weekendTimetable } from "./weekend";

const at = (time: string) => new Date(`${time}+09:00`);
const MONDAY = at("2027-01-04T09:00:00");
const SAT = "2027-01-09";
const SUN = "2027-01-10";
const slot = (starts_on: string, start_time: string | null = null, end_time: string | null = null, ends_on = starts_on) => ({ starts_on, ends_on, start_time, end_time });
const event = (public_id: string, occurrences: CalendarEvent["occurrences"], over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  public_id, name: public_id, city_name: "つくば市", category_slug: "community", is_free: null, event_status: "scheduled", occurrences, ...over,
});
const timetable = (events: CalendarEvent[], now = MONDAY) => {
  const result = weekendTimetable(calendarDays(events, now), events, now);
  if (!result) throw new Error("no timetable");
  return result;
};
const saturday = (events: CalendarEvent[], now = MONDAY) => timetable(events, now).days[0];
const ids = (rows: { id: string }[]) => rows.map((row) => row.id);
const marks = (events: CalendarEvent[]) => saturday(events).timed[0].marks;

describe("the days of the timetable", () => {
  it("are Saturday and Sunday from Monday to Saturday, and on Sunday only that Sunday, as in the list /events?date=weekend", () => {
    const dates = (now: string) => timetable([], at(now)).days.map((d) => d.date);
    expect(dates("2027-01-04T00:00:00")).toEqual([SAT, SUN]);
    expect(dates("2027-01-09T23:59:00")).toEqual([SAT, SUN]);
    expect(dates("2027-01-10T00:00:00")).toEqual([SUN]);
    expect(dates("2027-01-11T00:00:00")).toEqual(["2027-01-16", "2027-01-17"]);
  });

  it("deliberately do not grow to a holiday next to the weekend, since the list they link to does not either", () => {
    expect(timetable([event("holiday", [slot("2027-01-11", "10:00:00")])], at("2027-01-08T09:00:00")).total).toBe(0);
  });

  it("open on the first day that still has something, so Saturday unless it is empty or over, and on the first day when both are empty", () => {
    const opened = (events: CalendarEvent[], now = MONDAY) => timetable(events, now).opened;
    const morning = event("morning", [slot(SAT, "09:00:00", "10:00:00")]);
    const sunday = event("sunday", [slot(SUN, "09:00:00")]);
    expect(opened([morning, sunday])).toBe(SAT);
    expect(opened([morning, sunday], at("2027-01-09T11:00:00"))).toBe(SUN);
    expect(opened([sunday])).toBe(SUN);
    expect(opened([sunday], at("2027-01-10T08:00:00"))).toBe(SUN);
    expect(opened([])).toBe(SAT);
  });

  it("are missing when the calendar could not be read, so a failure is never shown as a weekend without events", () => {
    expect(weekendTimetable([], [], MONDAY)).toBeNull();
  });
});

describe("the rows of a day", () => {
  it("are in order of start time and then name, with the time text, city, fee and children the calendar gives", () => {
    const day = saturday([
      event("noon", [slot(SAT, "12:00:00", "15:00:00")], { is_free: true, category_slug: "kids" }),
      event("b", [slot(SAT, "09:00:00")]),
      event("a", [slot(SAT, "09:00:00")]),
    ]);
    expect(ids(day.timed)).toEqual(["a", "b", "noon"]);
    expect(day.timed[2]).toMatchObject({ times: ["12:00〜15:00"], city: "つくば市", free: true, kids: true, href: "/events/noon" });
  });

  it("put events without a time, or over several days, after the rest without marks, and give no time or only the days they run, since a time given for a period may be that of its first day", () => {
    const day = saturday([
      event("days", [slot("2027-01-06", "09:00:00", "17:00:00", "2027-01-12")]),
      event("untimed", [slot(SAT)]),
    ]);
    expect(day.timed).toEqual([]);
    expect(day.others.map(({ id, times }) => [id, times])).toEqual([["untimed", []], ["days", ["1/6〜1/12"]]]);
  });

  it("leave out runs of more than 31 days and cancelled events, and keep a rescheduled one with its mark, as the calendar does", () => {
    const result = timetable([
      event("season", [slot("2026-11-28", null, null, "2027-02-26")]),
      event("cancelled", [slot(SAT, "10:00:00")], { event_status: "cancelled" }),
      event("moved", [slot(SAT, "10:00:00")], { event_status: "postponed" }),
    ]);
    expect(ids(result.days[0].timed)).toEqual(["moved"]);
    expect(result.days[0].timed[0].rescheduled).toBe(true);
    expect(result.days[0].others).toEqual([]);
  });

  it("tell for each day whether a run left out for its length is held then, but not for programmes of 180 days or more, whose days are not known", () => {
    const longRuns = (events: CalendarEvent[]) => timetable(events).days.map((day) => day.longRun);
    expect(longRuns([event("season", [slot("2026-11-28", null, null, "2027-01-09")])])).toEqual([true, false]);
    expect(longRuns([event("month", [slot("2026-12-10", null, null, "2027-01-09")])])).toEqual([false, false]);
    expect(longRuns([event("programme", [slot("2026-04-01", null, null, "2027-03-31")])])).toEqual([false, false]);
    expect(longRuns([event("off", [slot("2026-11-28", null, null, "2027-02-26")], { event_status: "cancelled" })])).toEqual([false, false]);
  });

  it("drop what is already over today, and keep the later session of the same event", () => {
    const day = saturday([event("talk", [slot(SAT, "10:30:00", "11:00:00"), slot(SAT, "14:00:00", "14:30:00")]), event("over", [slot(SAT, "09:00:00", "10:00:00")])], at("2027-01-09T12:00:00"));
    expect(ids(day.timed)).toEqual(["talk"]);
    expect(day.timed[0].times).toEqual(["14:00〜14:30"]);
    expect(day.timed[0].marks).toHaveLength(1);
  });
});

describe("a day with more events than rows", () => {
  const timed = (id: string, time: string, over: Partial<CalendarEvent> = {}) => event(id, [slot(SAT, time)], over);
  const mornings = Array.from({ length: 9 }, (_, i) => timed(`m${i}`, `09:0${i}:00`));

  it("keeps eight and counts the rest", () => {
    const eight = saturday(mornings.slice(0, WEEKEND_ROWS));
    expect([eight.timed.length, eight.more]).toEqual([8, 0]);
    const nine = saturday(mornings);
    expect([nine.timed.length, nine.more]).toEqual([8, 1]);
  });

  it("takes from the morning and the afternoon in turn, since the first eight by time would hide every afternoon and leave nothing to choose between, and still lists them by time", () => {
    const day = saturday([...mornings, timed("p1", "13:00:00"), timed("p2", "15:00:00"), timed("noon", "12:00:00")]);
    expect(ids(day.timed)).toEqual(["m0", "m1", "m2", "m3", "m4", "noon", "p1", "p2"]);
    expect(day.more).toBe(4);
  });

  it("takes children's events first, even one without a time, since most readers look for somewhere to go with children, and long-lasting ones last", () => {
    const day = saturday([
      ...mornings,
      event("days", [slot("2027-01-06", null, null, "2027-01-12")]),
      event("film", [slot(SAT)], { category_slug: "kids" }),
      timed("story", "14:00:00", { category_slug: "kids" }),
    ]);
    expect(ids(day.timed)).toEqual(["m0", "m1", "m2", "m3", "m4", "m5", "story"]);
    expect(ids(day.others)).toEqual(["film"]);
    expect(day.more).toBe(4);
  });
});

describe("the time axis", () => {
  const axis = (events: CalendarEvent[]) => timetable(events).axis;

  it("runs from 9 to 18 and grows by whole hours to fit the shown events of both days, so switching the day keeps the scale", () => {
    expect(axis([event("a", [slot(SAT, "10:00:00", "17:00:00")])])).toEqual({ from: 9, to: 18 });
    expect(axis([event("a", [slot(SAT, "08:10:00")]), event("b", [slot(SUN, "17:00:00", "20:30:00")])])).toEqual({ from: 8, to: 21 });
  });

  it("leaves room after a start without an end, so its line is not cut at the edge", () => {
    expect(axis([event("a", [slot(SAT, "18:00:00")])]).to).toBe(19);
  });

  it("never starts before 6 or goes past midnight, so one visit at midnight does not squeeze the day", () => {
    expect(axis([event("a", [slot(SAT, "00:00:00")]), event("b", [slot(SAT, "22:00:00", "02:00:00")])])).toEqual({ from: 6, to: 24 });
  });
});

describe("a mark on the axis", () => {
  it("is a bar over the time when the end is known, in shares of the axis", () => {
    expect(marks([event("a", [slot(SAT, "09:00:00", "18:00:00")])])).toEqual([{ left: 0, width: 100, early: false, late: false }]);
    expect(marks([event("a", [slot(SAT, "13:30:00", "18:00:00")])])).toEqual([{ left: 50, width: 50, early: false, late: false }]);
  });

  it("is only a point when the end is not known, or is the same as the start, never a guessed length", () => {
    expect(marks([event("a", [slot(SAT, "13:30:00")])])).toEqual([{ left: 50, width: null, early: false, late: false }]);
    expect(marks([event("a", [slot(SAT, "13:30:00", "13:30:00")])])).toEqual([{ left: 50, width: null, early: false, late: false }]);
  });

  it("is there once per session, in order, and once for the same session listed twice", () => {
    const twice = [slot(SAT, "13:30:00"), slot(SAT, "09:00:00"), slot(SAT, "13:30:00")];
    expect(marks([event("a", twice)]).map((m) => m.left)).toEqual([0, 50]);
    expect(marks([event("a", [slot(SAT, "09:00:00"), slot(SUN, "13:30:00")])])).toHaveLength(1);
  });

  it("stops at midnight when the event goes on into the next day, and says so", () => {
    expect(marks([event("a", [slot(SAT, "21:00:00", "02:00:00")])])).toEqual([{ left: 80, width: 20, early: false, late: true }]);
  });

  it("starts at the left edge when the event starts before 6, and says so, whether or not its end is on the axis", () => {
    expect(marks([event("a", [slot(SAT, "00:00:00", "15:00:00")])])).toEqual([{ left: 0, width: 75, early: true, late: false }]);
    expect(marks([event("a", [slot(SAT, "00:00:00")])])).toEqual([{ left: 0, width: null, early: true, late: false }]);
    expect(marks([event("a", [slot(SAT, "04:00:00", "06:00:00")])])).toEqual([{ left: 0, width: null, early: true, late: false }]);
  });
});

describe("the counts behind the links to the lists", () => {
  it("count each event of the weekend once, and children's events by category as the list for children does", () => {
    const result = timetable([event("both", [slot(SAT), slot(SUN)], { category_slug: "kids" }), event("one", [slot(SUN)]), event("later", [slot("2027-01-16")])]);
    expect([result.total, result.kids]).toEqual([2, 1]);
  });

  it("count a run of 32 to 179 days, which the lists show, but not one of 180 days or more, whose held days are not known, nor what is cancelled or over", () => {
    const result = timetable([
      event("season", [slot("2026-11-28", null, null, "2027-02-26")]),
      event("year", [slot("2026-04-01", null, null, "2027-03-31")], { category_slug: "kids" }),
      event("cancelled", [slot(SAT)], { event_status: "cancelled" }),
    ]);
    expect([result.total, result.kids]).toEqual([1, 0]);
    expect(timetable([event("over", [slot(SAT, "09:00:00", "10:00:00")])], at("2027-01-09T11:00:00")).total).toBe(0);
  });
});
