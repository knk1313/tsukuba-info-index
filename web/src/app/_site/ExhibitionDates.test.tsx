import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import detail from "@/app/(site)/events/[id]/page.tsx?raw";
import { EventCard, eventBadge } from "@/components";
import { formatEventSchedule } from "@/components/format";
import { calendarDays, longRuns, type CalendarEvent } from "@/lib/calendar";
import { eventSchedule, headingDate, runUntilOver, toEventSummary, wholeRun, withWholeRun, type EventRow, type OccurrenceTimes } from "@/lib/search/mappers";
import type { EntityDetail } from "@/lib/search/repository";
import { eventHeading } from "@/lib/seo/metadata";
import { eventShareCard } from "@/lib/seo/og-cards";
import { EventDateRow } from "./EventDateRows";

const part = (starts_on: string, ends_on = starts_on, start_time: string | null = "09:30:00", end_time: string | null = "17:00:00"): OccurrenceTimes => ({ starts_on, ends_on, start_time, end_time });
const PARTS = [part("2027-01-07", "2027-01-11"), part("2027-01-13", "2027-01-16"), part("2027-01-17", "2027-01-17", "09:30:00", "12:00:00")];
const at = (time: string) => new Date(`${time}:00+09:00`);

function rowOf(next: OccurrenceTimes, over: Partial<EventRow> = {}): EventRow {
  return {
    public_id: "e1",
    name: "めぐる展",
    city_name: "横浜市中区",
    category_name: null,
    venue_name: "横浜美術館",
    is_free: null,
    fee_text: null,
    event_status: "scheduled",
    next_starts_on: next.starts_on,
    next_ends_on: next.ends_on,
    next_start_time: next.start_time,
    next_end_time: next.end_time,
    audiences: null,
    last_verified_at: null,
    source_names: null,
    total_count: 1,
    ...over,
  };
}

const entity: EntityDetail = {
  public_id: "e1",
  status: "published",
  kind: "event",
  name: "めぐる展",
  summary: null,
  city: { slug: "yokohama-naka", name: "横浜市中区" },
  category: null,
  areas: [],
  last_verified_at: null,
  last_fetched_at: null,
  sources: [],
  place: null,
  event: {
    event_status: "scheduled",
    venue_name: "横浜美術館",
    address: null,
    is_free: null,
    fee_text: null,
    audiences: [],
    official_url: null,
    application_url: null,
    place_public_id: null,
    place_kind: null,
    occurrences: PARTS,
  },
};

const calendarEvent: CalendarEvent = { public_id: "e1", name: "めぐる展", city_name: "横浜市中区", category_slug: null, is_free: null, event_status: "scheduled", occurrences: PARTS };
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const timesOn = (date: string, now: Date) => calendarDays([calendarEvent], now).find((day) => day.date === date)?.entries.map((entry) => entry.times);

describe("an exhibition split by its closed days, wherever its dates are shown", () => {
  it.each([
    ["before it opens", "2026-12-30T12:00", PARTS[0]],
    ["on its first day", "2027-01-07T12:00", PARTS[0]],
    ["on a closed day", "2027-01-12T12:00", PARTS[1]],
    ["in its second part", "2027-01-14T12:00", PARTS[1]],
    ["on the morning of its last day", "2027-01-17T10:00", PARTS[2]],
  ])("ends on its last day %s: in the title, the description, the share card, the lists, the cards and the calendar", (_, time, next) => {
    const now = at(time);
    const row = withWholeRun(rowOf(next), PARTS, now);
    const heading = headingDate(PARTS, "scheduled", now);
    const run = wholeRun(PARTS, now)!;
    expect(eventHeading({ name: "めぐる展", city: "横浜市中区", startsOn: heading!.startsOn, endsOn: heading!.endsOn })).toBe("めぐる展（横浜市中区・2027/1/7〜1/17）");
    expect(formatEventSchedule(eventSchedule(run.starts_on, run.ends_on, run.start_time, run.end_time))).toBe("2027/1/7(木)〜1/17(日)");
    expect(eventShareCard(entity, now).leaf).toMatchObject({ from: { date: "1/7" }, to: { date: "1/17" }, more: false });
    expect(text(renderToStaticMarkup(<EventDateRow row={row} now={now} />))).toMatch(/〜(1\/)?17 /);
    expect(text(renderToStaticMarkup(<EventCard event={toEventSummary(row)} now={now.toISOString()} />))).toContain("2027/1/7(木)〜1/17(日)");
  });

  it("shows the whole run on each day of the calendar it is open, nothing on the closed day, and the hours on a day that has its own", () => {
    const now = at("2026-12-30T12:00");
    expect(timesOn("2027-01-08", now)).toEqual([["1/7〜1/17"]]);
    expect(timesOn("2027-01-12", now)).toEqual([]);
    expect(timesOn("2027-01-14", now)).toEqual([["1/7〜1/17"]]);
    expect(timesOn("2027-01-17", now)).toEqual([["09:30〜12:00"]]);
    expect(longRuns([calendarEvent], now)).toEqual([]);
  });

  it("shows the whole run among the long ones too, when one of its parts is long", () => {
    const parts = [part("2027-01-05", "2027-02-14"), part("2027-02-16", "2027-02-21")];
    expect(longRuns([{ ...calendarEvent, occurrences: parts }], at("2026-12-30T12:00")).map((entry) => entry.times)).toEqual([["2027/1/5〜2/21"]]);
  });

  it("has the same badge in the lists and on its page, which is 開催中 from the first day to the last, closed days included, as for an exhibition whose closed days are not known", () => {
    for (const [time, next] of [["2027-01-12T12:00", PARTS[1]], ["2027-01-14T12:00", PARTS[1]]] as const) {
      const now = at(time);
      expect(eventBadge(toEventSummary(withWholeRun(rowOf(next), PARTS, now)), now.toISOString()).label).toBe("開催中");
    }
    expect(detail).toContain("runUntilOver(main, event.occurrences, new Date(now))");
  });

  it("is over once the hours of its last day have passed, not at midnight", () => {
    const now = at("2027-01-17T12:30");
    expect(runUntilOver(PARTS[2], PARTS, now)).toEqual(PARTS[2]);
    expect(eventBadge(toEventSummary(withWholeRun(rowOf(PARTS[2]), PARTS, now)), now.toISOString()).label).toBe("終了");
  });

  it("leaves the row of any other event as the search gave it", () => {
    const now = at("2026-12-30T12:00");
    const classes = [part("2027-01-15"), part("2027-01-16")];
    for (const occurrences of [[], classes]) {
      const row = rowOf(classes[0]);
      expect(withWholeRun(row, occurrences, now)).toEqual(row);
    }
  });
});
