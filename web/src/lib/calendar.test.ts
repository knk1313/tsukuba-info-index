import { shadeLevel } from "@/components/CountShade";
import { describe, expect, it } from "vitest";
import {
  CALENDAR_VIEWS,
  DAY_STEPS,
  STRIP_DAYS,
  calendarDays,
  calendarMonths,
  calendarRange,
  dayHref,
  longRuns,
  monthsLabel,
  stripDays,
  viewCount,
  type CalendarEvent,
} from "./calendar";

const at = (time: string) => new Date(`${time}+09:00`);
const NOW = at("2026-12-28T09:00:00");
const slot = (starts_on: string, ends_on = starts_on, start_time: string | null = null, end_time: string | null = null) => ({ starts_on, ends_on, start_time, end_time });
const event = (public_id: string, occurrences: CalendarEvent["occurrences"], over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  public_id, name: public_id, city_name: "横浜市中区", category_slug: "community", is_free: null, event_status: "scheduled", occurrences, ...over,
});
const idsOn = (events: CalendarEvent[], date: string, now = NOW) => calendarDays(events, now).find((d) => d.date === date)?.entries.map((e) => e.id);
const daysWith = (events: CalendarEvent[], now = NOW) => calendarDays(events, now).filter((d) => d.entries.length > 0).map((d) => d.date);

describe("the days the calendar covers", () => {
  it("runs from today to the end of next month, across the year", () => {
    expect(calendarRange(NOW)).toEqual({ from: "2026-12-28", to: "2027-01-31" });
  });

  it("goes by the date in Japan, so it moves on at midnight in Tokyo and not nine hours later", () => {
    expect(calendarRange(new Date("2026-12-31T14:59:00Z"))).toEqual({ from: "2026-12-31", to: "2027-01-31" });
    expect(calendarRange(new Date("2026-12-31T15:00:00Z"))).toEqual({ from: "2027-01-01", to: "2027-02-28" });
  });

  it("always reaches two weeks ahead, even on the last day of January before a short February", () => {
    const days = stripDays(calendarDays([], at("2027-01-31T09:00:00")));
    expect(days).toHaveLength(STRIP_DAYS);
    expect(days.at(-1)?.date).toBe("2027-02-13");
  });

  it("names the months for the title once per year", () => {
    expect(monthsLabel(NOW)).toBe("2026年12月・2027年1月");
    expect(monthsLabel(at("2027-01-05T09:00:00"))).toBe("2027年1月・2月");
  });
});

describe("what is on each day", () => {
  it("puts an event with several days on every one of them, not only on the next", () => {
    expect(daysWith([event("a", [slot("2027-01-10"), slot("2027-01-16"), slot("2027-01-24")])])).toEqual(["2027-01-10", "2027-01-16", "2027-01-24"]);
  });

  it("puts an event that runs over days on each day it covers, across the end of the month and the year", () => {
    expect(daysWith([event("a", [slot("2026-12-30", "2027-01-02")])])).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });

  it("starts at today for an event that began earlier, and stops at the end of next month for one that goes on", () => {
    const days = daysWith([event("a", [slot("2026-12-20", "2026-12-29"), slot("2027-01-30", "2027-02-10")])]);
    expect(days).toEqual(["2026-12-28", "2026-12-29", "2027-01-30", "2027-01-31"]);
  });

  it("keeps an event that ends after midnight on the evening it starts, since nobody looks for it on the next day", () => {
    const days = calendarDays([event("a", [slot("2026-12-31", "2026-12-31", "23:00:00", "01:00:00")])], NOW);
    expect(days.filter((d) => d.entries.length > 0).map((d) => d.date)).toEqual(["2026-12-31"]);
    expect(days.find((d) => d.date === "2026-12-31")?.entries[0].times).toEqual(["23:00〜翌01:00"]);
  });

  it("counts an event with a morning and an afternoon session once, and shows both times in order", () => {
    const [entry, ...rest] = calendarDays([event("a", [slot("2027-01-10", "2027-01-10", "14:00:00", "15:00:00"), slot("2027-01-10", "2027-01-10", "10:00:00", "11:00:00")])], NOW).find((d) => d.date === "2027-01-10")!.entries;
    expect(rest).toEqual([]);
    expect(entry.times).toEqual(["10:00〜11:00", "14:00〜15:00"]);
  });

  it("shows only the start when no end is known, and no time at all when none is known", () => {
    const events = [event("a", [slot("2027-01-10", "2027-01-10", "10:00:00")]), event("b", [slot("2027-01-10")])];
    expect(calendarDays(events, NOW).find((d) => d.date === "2027-01-10")!.entries.map((e) => e.times)).toEqual([["10:00〜"], []]);
  });

  it("shows only the period for an event over several days, since a day of the calendar has no room for the hours too, and those may belong to the first and last day only", () => {
    expect(calendarDays([event("a", [slot("2027-01-22", "2027-01-26", "10:00:00", "18:00:00")])], NOW).find((d) => d.date === "2027-01-23")!.entries[0].times).toEqual(["1/22〜1/26"]);
  });

  it("lists the events of that day alone first by time, then ones without a time, then ones over several days by their last day", () => {
    const day = "2027-01-10";
    const events = [
      event("late-run", [slot("2027-01-05", "2027-01-20")]),
      event("short-run", [slot("2027-01-09", "2027-01-11")]),
      event("untimed", [slot(day)]),
      event("noon", [slot(day, day, "12:00:00")]),
      event("morning", [slot(day, day, "09:00:00")]),
    ];
    expect(idsOn(events, day)).toEqual(["morning", "noon", "untimed", "short-run", "late-run"]);
  });

  it("drops a session of today once it has ended, and keeps one that is still going on", () => {
    const events = [event("over", [slot("2026-12-28", "2026-12-28", "09:00:00", "10:00:00")]), event("open", [slot("2026-12-28", "2026-12-28", "09:00:00", "16:00:00")])];
    expect(idsOn(events, "2026-12-28", at("2026-12-28T12:00:00"))).toEqual(["open"]);
  });

  it("leaves out cancelled events, and keeps a rescheduled one with a mark", () => {
    const events = [event("off", [slot("2027-01-10")], { event_status: "cancelled" }), event("moved", [slot("2027-01-10")], { event_status: "postponed" })];
    expect(calendarDays(events, NOW).find((d) => d.date === "2027-01-10")!.entries.map((e) => [e.id, e.rescheduled])).toEqual([["moved", true]]);
  });

  it("keeps a day without events as an empty day, not a missing one", () => {
    const days = calendarDays([], NOW);
    expect(days).toHaveLength(35);
    expect(days.every((d) => d.entries.length === 0)).toBe(true);
  });
});

describe("exhibitions that run for long", () => {
  const month = event("month", [slot("2027-01-01", "2027-02-01")]);
  const longer = event("longer", [slot("2027-01-01", "2027-02-02")]);
  const season = event("season", [slot("2026-11-01", "2027-03-31")]);
  const year = event("year", [slot("2026-04-01", "2027-03-31")]);

  it("counts a run of up to 31 days between first and last day on its days, and puts a longer one in a list of its own, since it would shade every day alike", () => {
    const events = [month, longer, season];
    expect(idsOn(events, "2027-01-10")).toEqual(["month"]);
    expect(longRuns(events, NOW).map((e) => [e.id, ...e.times])).toEqual([
      ["longer", "2027/1/1〜2/2"],
      ["season", "2026/11/1〜2027/3/31"],
    ]);
  });

  it("shows a programme of 180 days or more nowhere, since the days it is really held are not known", () => {
    expect(longRuns([year], NOW)).toEqual([]);
    expect(daysWith([year])).toEqual([]);
  });

  it("splits by occurrence, so an exhibition with a talk on one day is in both places", () => {
    const both = event("both", [slot("2027-01-05", "2027-03-28"), slot("2027-01-17", "2027-01-17", "13:00:00")]);
    expect(daysWith([both])).toEqual(["2027-01-17"]);
    expect(longRuns([both], NOW).map((e) => e.id)).toEqual(["both"]);
  });

  it("leaves out runs that are over, cancelled or start after the last day shown", () => {
    const events = [
      event("over", [slot("2026-10-01", "2026-12-27")]),
      event("off", [slot("2026-12-01", "2027-02-01")], { event_status: "cancelled" }),
      event("later", [slot("2027-02-01", "2027-04-01")]),
    ];
    expect(longRuns(events, NOW)).toEqual([]);
  });
});

describe("the month tables", () => {
  const months = calendarMonths(calendarDays([event("a", [slot("2027-01-10")])], NOW));

  it("has this month and next, in weeks of seven that start on Sunday like most calendars in Japan", () => {
    expect(months.map((m) => [m.label, m.id])).toEqual([["2026年12月", "m-2026-12"], ["2027年1月", "m-2027-01"]]);
    for (const month of months) for (const week of month.weeks) expect(week).toHaveLength(7);
    expect(months[1].weeks[0].map((c) => c?.day ?? null)).toEqual([null, null, null, null, null, 1, 2]);
  });

  it("leaves out the weeks that are wholly over, so the coming days stay near the top at the end of a month, and marks the past days of this week", () => {
    expect(months[0].weeks.map((week) => week.map((c) => c?.day ?? null))).toEqual([[27, 28, 29, 30, 31, null, null]]);
    expect(months[0].weeks[0].slice(0, 3).map((c) => [c?.past, c?.today])).toEqual([[true, false], [false, true], [false, false]]);
  });

  it("covers a whole month on its first day", () => {
    const [february] = calendarMonths(calendarDays([], at("2027-02-01T00:00:00")));
    expect(february.weeks.flat().filter(Boolean)).toHaveLength(28);
  });

  it("knows the weekday and the holiday of a day", () => {
    const day = months[1].weeks.flat().find((c) => c?.date === "2027-01-11");
    expect(day).toMatchObject({ weekday: 1, holiday: "成人の日" });
  });

  it("gives a past day no entries, since what is over needs no link", () => {
    const past = calendarMonths(calendarDays([event("a", [slot("2026-12-27")])], NOW))[0].weeks[0][0];
    expect(past?.entries).toEqual([]);
  });
});

describe("narrowing down", () => {
  const events = [
    event("kids", [slot("2027-01-10")], { category_slug: "kids", is_free: false }),
    event("free", [slot("2027-01-10")], { is_free: true }),
    event("both", [slot("2027-01-10")], { category_slug: "kids", is_free: true }),
    event("unknown", [slot("2027-01-10")]),
  ];
  const day = calendarDays(events, NOW).find((d) => d.date === "2027-01-10")!;

  it("counts for all, for children, for free and for both, taking children from the category as /events?category=kids does and never treating an unknown fee as free", () => {
    expect(CALENDAR_VIEWS.map((view) => [view, viewCount(day.entries, view)])).toEqual([["all", 4], ["kids", 2], ["free", 2], ["kids-free", 1]]);
  });
});

describe("shade and link of a day", () => {
  it.each([[0, 0], [1, 1], [2, 1], [3, 2], [5, 2], [6, 3], [9, 3], [10, 4], [40, 4]])("shades %i events at level %i of four, on a fixed scale so the same number looks the same in every month", (count, level) => {
    expect(shadeLevel(count, DAY_STEPS)).toBe(level);
  });

  it("points at the day inside the calendar page, so it works without JavaScript and can be shared", () => {
    expect(dayHref("2027-01-10")).toBe("/calendar#d-2027-01-10");
  });
});
