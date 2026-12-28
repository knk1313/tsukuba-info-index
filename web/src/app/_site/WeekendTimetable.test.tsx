import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { calendarDays, type CalendarEvent } from "@/lib/calendar";
import { weekendTimetable } from "@/lib/weekend";
import css from "./WeekendTimetable.css?raw";
import { WeekendTimetable } from "./WeekendTimetable";

const MONDAY = new Date("2027-01-04T09:00:00+09:00");
const slot = (starts_on: string, start_time: string | null = null, end_time: string | null = null, ends_on = starts_on) => ({ starts_on, ends_on, start_time, end_time });
const event = (public_id: string, occurrences: CalendarEvent["occurrences"], over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  public_id, name: `催し${public_id}`, city_name: "取手市", category_slug: null, is_free: null, event_status: "scheduled", occurrences, ...over,
});
const render = (events: CalendarEvent[], now = MONDAY) => {
  const weekend = weekendTimetable(calendarDays(events, now), events, now);
  if (!weekend) throw new Error("no timetable");
  return renderToStaticMarkup(<WeekendTimetable weekend={weekend} />);
};
const text = (markup: string) => markup.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const story = event("story", [slot("2027-01-09", "11:30:00")], { category_slug: "kids", is_free: true });
const talk = event("talk", [slot("2027-01-10", "10:30:00", "11:00:00"), slot("2027-01-10", "14:00:00", "14:30:00")]);

describe("WeekendTimetable", () => {
  it("switches between the two days with radio buttons that need no JavaScript, open on the first day with an event", () => {
    const markup = render([talk]);
    expect(markup).toContain('role="radiogroup" aria-label="日にち"');
    expect([...markup.matchAll(/<input type="radio" name="weekend-day"([^>]*)\/>(.*?)<\/label>/g)].map((m) => [m[1].trim(), text(m[2])])).toEqual([
      ['value="0"', "1/9 土"],
      ['checked="" value="1"', "1/10 日"],
    ]);
  });

  it("has no switch when only Sunday is left", () => {
    expect(render([talk], new Date("2027-01-10T08:00:00+09:00"))).not.toContain("<input");
  });

  it("shows both days at once where the browser cannot follow the radio buttons, and side by side on a wide screen, where nothing needs to be switched", () => {
    expect(css).toMatch(/@supports not selector\(:has\(\*\)\) \{\s*\.app__week-switch \{\s*display: none;/);
    expect(css).toMatch(/@media \(min-width: 800px\)/);
  });

  it("names each day's region for screen readers, which also hold where a phone hides the heading beside the switch, and drops the heading of a lone Sunday, which the section already names", () => {
    const markup = render([story, talk]);
    expect([...markup.matchAll(/<section[^>]*aria-label="([^"]*)"><h3>(.*?)<\/h3>/g)].map((m) => [m[1], m[2]])).toEqual([["1月9日(土)", "1月9日(土)"], ["1月10日(日)", "1月10日(日)"]]);
    const sunday = render([talk], new Date("2027-01-10T08:00:00+09:00"));
    expect(sunday).toContain('aria-label="1月10日(日)"');
    expect(sunday).not.toContain("<h3");
  });

  it("says the time, city, children and free in words next to the name, and hides the axis and its marks from screen readers since they say the same", () => {
    const markup = render([story]);
    const row = markup.match(/<li.*?<\/li>/)?.[0] ?? "";
    expect(row).toContain('<a href="/events/story">催しstory</a>');
    expect(text(row)).toBe("催しstory 11:30〜 取手市 子供向け 無料");
    expect(markup.match(/<div class="app__week-hours"[^>]*>/)?.[0]).toContain('aria-hidden="true"');
    expect(row).toMatch(/<div class="app__week-track" aria-hidden="true">/);
  });

  it("draws a bar for each session with a known end, and only a dot where no end is known", () => {
    const shapes = (markup: string) => [...markup.matchAll(/<span class="(app__week-(?:bar|dot)[^"]*)" style="([^"]*)"/g)].map((m) => [m[1], m[2]]);
    expect(shapes(render([story]))).toEqual([["app__week-dot", "left:27.78%"]]);
    expect(shapes(render([talk]))).toEqual([
      ["app__week-bar", "left:16.67%;width:5.56%"],
      ["app__week-bar", "left:55.56%;width:5.56%"],
    ]);
  });

  it("cuts the bar flat where the event goes on past the axis", () => {
    const markup = render([event("night", [slot("2027-01-09", "00:00:00", "09:00:00"), slot("2027-01-09", "21:00:00", "02:00:00")])]);
    expect(markup).toContain('class="app__week-bar is-early"');
    expect(markup).toContain('class="app__week-bar is-late"');
  });

  it("lists events without a time or over several days below, with dates and without a track, and leaves out the axis on a day with only those", () => {
    const markup = render([event("days", [slot("2027-01-06", null, null, "2027-01-12")]), talk]);
    const [saturday, sunday] = markup.split("<h3").slice(1);
    expect(saturday).toContain("1/6〜1/12");
    expect(saturday).not.toContain("app__week-track");
    expect(saturday).not.toContain("app__week-hours");
    expect(sunday.indexOf("催しtalk")).toBeLessThan(sunday.indexOf("催しdays"));
  });

  it("links what is left over to that day in the calendar, and names the day for those who hear the link alone", () => {
    const markup = render(Array.from({ length: 13 }, (_, i) => event(`${i}`, [slot("2027-01-09", "10:00:00")])));
    expect(markup).toContain('href="/calendar#d-2027-01-09" aria-label="1月9日(土)のほか5件">ほか5件</a>');
    expect(render([talk])).not.toContain("ほか");
  });

  it("says a coming day has nothing yet, but only that nothing is left once the day has come", () => {
    expect(text(render([talk]))).toContain("1月9日(土) まだありません");
    const late = render([talk], new Date("2027-01-09T21:00:00+09:00"));
    expect(late).toContain("このあとのイベントはありません");
    expect(late).not.toContain("まだありません");
  });

  it("links the weekend list on an empty day that a longer run covers, and still says a day without one is empty", () => {
    const run = event("run", [slot("2026-12-01", null, null, "2027-01-09")]);
    const [saturday, sunday] = render([run]).split("<h3").slice(1);
    expect(saturday).toContain('<p class="app__week-none"><a href="/events?date=weekend">長期の展示など</a></p>');
    expect(saturday).not.toContain("ありません");
    expect(sunday).toContain('<p class="app__week-none">まだありません</p>');
    expect(render([story, run]).split("<h3")[1]).not.toContain("長期の展示");
  });

  it("keeps the chosen day and every mark visible in forced colours, which would otherwise wipe out their backgrounds, by painting them in the reader's own colours", () => {
    const forced = css.match(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/)?.[1] ?? "";
    expect(forced).toMatch(/\.app__week-switch label:has\(:checked\) \{\s*forced-color-adjust: none;\s*background: Highlight;\s*color: HighlightText;/);
    expect(forced).toMatch(/\.app__week-track \{\s*forced-color-adjust: none;/);
    expect(forced).toMatch(/\.app__week-bar,\s*\.app__week-dot,\s*\.is-early::before,\s*\.is-late::after \{\s*background: CanvasText;/);
    expect(forced).not.toContain("var(");
  });

  it("marks a rescheduled event, since the date a reader heard before may be wrong", () => {
    expect(text(render([event("moved", [slot("2027-01-09", "10:00:00")], { event_status: "postponed" })]))).toContain("日程変更");
  });

  it("keeps each day button at least 44px high and shows hover colours only with a real pointer, since a phone keeps them after a tap", () => {
    expect(css).toMatch(/\.app__week-switch label\s*\{[^}]*min-height: 44px/);
    expect(css.replace(/@media \(hover: hover\) \{[\s\S]*?\n\}/g, "")).not.toContain(":hover");
  });
});
