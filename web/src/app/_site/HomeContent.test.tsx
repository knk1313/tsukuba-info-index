import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { EventRow, PlaceRow } from "@/lib/search/mappers";
import { calendarDays, type CalendarEvent } from "@/lib/calendar";
import { weekendTimetable } from "@/lib/weekend";
import { HomeContent, type HomeData } from "./HomeContent";
import { withIcons } from "./shortcut-icons";

const event = (public_id: string, name: string): EventRow => ({
  public_id, name, city_name: "つくば市", category_name: "子供向け", venue_name: null, is_free: true, fee_text: null, event_status: "scheduled",
  next_starts_on: "2026-12-26", next_ends_on: "2026-12-26", next_start_time: null, next_end_time: null, audiences: ["小学生"],
  last_verified_at: null, source_names: null, total_count: 1,
});
const place = (public_id: string, name: string): PlaceRow => ({
  public_id, name, city_name: "つくば市", category_name: null, area_names: null, address: null, hours_text: null, fee_text: null,
  is_free: null, amenities: null, last_verified_at: null, source_names: null, total_count: 1,
});

const SATURDAY = new Date("2026-12-26T09:00:00+09:00");
const days = calendarDays(
  [{ public_id: "e1", name: "冬の市", city_name: null, category_slug: null, is_free: null, event_status: "scheduled", occurrences: [{ starts_on: "2027-01-02", ends_on: "2027-01-02", start_time: null, end_time: null }] }],
  SATURDAY,
);
const planned = (public_id: string, name: string, starts_on: string, ends_on = starts_on, category_slug: string | null = null): CalendarEvent => ({
  public_id, name, city_name: "つくば市", category_slug, is_free: true, event_status: "scheduled", occurrences: [{ starts_on, ends_on, start_time: null, end_time: null }],
});
const weekendOf = (events: CalendarEvent[], now = SATURDAY) => weekendTimetable(calendarDays(events, now), events, now);
const market = planned("e1", "冬の市", "2026-12-26");
const craft = planned("e2", "親子工作", "2026-12-27", "2026-12-27", "kids");
const data: HomeData = {
  days,
  weekend: weekendOf([market, craft]),
  latest: { items: [event("e3", "健康相談")] },
  facilities: [place("f1", "中央図書館")],
  spots: [place("s1", "中央公園")],
  cities: [{ slug: "tsukuba", name: "つくば市", events: 3, total: 5 }],
  categories: { event: [{ slug: "kids", name: "子供向け" }], facility: [{ slug: "library", name: "図書館" }], spot: [{ slug: "park", name: "公園" }], workspace: [] },
};
const render = (over: Partial<HomeData> = {}, now = SATURDAY) => renderToStaticMarkup(<HomeContent data={{ ...data, ...over }} now={now} />);
const headings = (markup: string) => [...markup.matchAll(/<h2>(.*?)<\/h2>/g)].map((m) => m[1]);

describe("HomeContent", () => {
  it("opens with the shortcuts, two weeks of days, then the weekend, and keeps new arrivals below the places, since the order of arrival says nothing about where to go", () => {
    const markup = render();
    expect(markup).toMatch(/^<nav class="bu-shortcuts" aria-label="目的から探す">/);
    expect(headings(markup)).toEqual([
      "2週間のイベント",
      "今週末のイベント 12/26(土)・27(日)",
      "公共施設",
      "公園・スポット",
      "新着のイベント",
      "種類から探す",
      "地域から探す",
    ]);
  });

  it("links the two weeks to the calendar, and drops them when no day has an event or the calendar could not be read", () => {
    const markup = render();
    expect(markup).toContain('<h2>2週間のイベント</h2><a href="/calendar">カレンダー</a>');
    expect(markup).toContain('href="/calendar#d-2027-01-02"');
    expect(headings(render({ days: [] }))[0]).toBe("今週末のイベント 12/26(土)・27(日)");
    expect(headings(render({ days: calendarDays([], SATURDAY) }))[0]).toBe("今週末のイベント 12/26(土)・27(日)");
  });

  it("names only the days that are left, so on Sunday the heading no longer promises Saturday", () => {
    expect(headings(render({}, new Date("2026-12-27T09:00:00+09:00")))[1]).toBe("今週末のイベント 12/27(日)");
  });

  it("shows the weekend as one timetable, with children's events among the others, and links both whole lists from its heading", () => {
    const markup = render();
    expect(markup).toContain('<h2>今週末のイベント 12/26(土)・27(日)</h2><a href="/events?date=weekend&amp;category=kids">子供向け</a><a href="/events?date=weekend">すべて見る</a>');
    expect(markup.split("親子工作")).toHaveLength(2);
    expect(markup).not.toContain("今週末の子供向けイベント 12");
  });

  it("drops the link to children's events and its shortcut when there is no such event", () => {
    const markup = render({ weekend: weekendOf([market]) });
    expect(markup).not.toContain("category=kids&");
    expect(markup).not.toContain("今週末の子供向けイベント");
    expect(markup).toContain('<h2>今週末のイベント 12/26(土)・27(日)</h2><a href="/events?date=weekend">すべて見る</a>');
  });

  it("points to coming events when the weekend has none, or nothing but programmes of 180 days or more, and then offers no shortcut to its lists", () => {
    const programme = planned("p1", "1歳6か月児健康診査", "2026-04-01", "2027-03-31", "kids");
    const monday = new Date("2026-12-21T09:00:00+09:00");
    for (const events of [[], [programme]]) {
      const markup = render({ weekend: weekendOf(events, monday) }, monday);
      expect(headings(markup)[1]).toBe("今週末のイベント 12/26(土)・27(日)");
      expect(markup).toContain('今週末のイベントはまだありません。<a href="/events">これからのイベント</a>');
      expect(markup).not.toContain("1歳6か月児健康診査");
      expect(markup.slice(0, markup.indexOf("</nav>"))).not.toContain("今週末");
    }
  });

  it("says only that nothing is left once a day of the weekend has come, since まだ would promise more, and says まだ from Monday to Friday", () => {
    const over: CalendarEvent = { ...craft, occurrences: [{ starts_on: "2026-12-27", ends_on: "2026-12-27", start_time: "10:00:00", end_time: "12:00:00" }] };
    for (const [at, events] of [["2026-12-27T18:00:00+09:00", [over]], ["2026-12-26T09:00:00+09:00", []]] as const) {
      const now = new Date(at);
      const markup = render({ weekend: weekendOf([...events], now) }, now);
      expect(markup, at).toContain('このあとのイベントはありません。<a href="/events">これからのイベント</a>');
      expect(markup, at).not.toContain("まだありません");
    }
    const friday = new Date("2026-12-25T23:59:00+09:00");
    expect(render({ weekend: weekendOf([], friday) }, friday)).toContain("今週末のイベントはまだありません。");
  });

  it("links the weekend list instead of saying there is nothing when only runs too long for the timetable are held", () => {
    const run = planned("r1", "冬の企画展", "2026-12-01", "2027-02-28", "kids");
    const markup = render({ weekend: weekendOf([run]) });
    expect(markup).toContain('<p class="app__empty"><a href="/events?date=weekend">長期の展示など</a></p>');
    expect(markup).not.toMatch(/今週末のイベントはまだ|このあとのイベントはありません|app__week-/);
    expect(markup.slice(0, markup.indexOf("</nav>"))).toContain('href="/events?date=weekend&amp;category=kids"');
  });

  it("says nothing about the weekend when the calendar could not be read, rather than that it is empty", () => {
    expect(render({ days: [], weekend: null })).not.toContain("今週末");
  });

  it("gives every shortcut its own icon, whichever of them the season and the weekend bring out, hidden from screen readers since the text says the same", () => {
    const categories = { ...data.categories, facility: [{ slug: "childcare", name: "児童館・子育て支援" }, { slug: "library", name: "図書館" }] };
    const markup = render({ categories, weekend: weekendOf([planned("e2", "親子工作", "2027-02-27", "2027-02-27", "kids")], new Date("2027-02-27T09:00:00+09:00")) }, new Date("2027-02-27T09:00:00+09:00"));
    const links = [...markup.slice(0, markup.indexOf("</nav>")).matchAll(/<a [^>]*>(.*?)<\/a>/g)].map((m) => m[1]);
    expect(links.map((link) => link.replace(/<[^>]*>/g, ""))).toEqual(["今週末の子供向けイベント", "今週末のイベント", "季節の催し", "梅の名所", "桜の名所", "公園マップ"]);
    const icons = links.map((link) => link.match(/^<svg[^>]*aria-hidden="true"[^>]*>(.*?)<\/svg>/)?.[1]);
    expect(icons.every(Boolean)).toBe(true);
    expect(new Set(icons).size).toBe(links.length);
  });

  it("has an icon ready for the map of parks, the calendar and the regions, unlike any other, so they fit in once they are linked", () => {
    const hrefs = ["/spots/map", "/calendar", "/areas", "/events?date=weekend", "/spots?category=park"];
    const icons = withIcons(hrefs.map((href) => ({ label: href, href }))).map(({ icon }) => renderToStaticMarkup(icon));
    expect(icons.every(Boolean)).toBe(true);
    expect(new Set(icons).size).toBe(hrefs.length);
    expect(withIcons([{ label: "ほか", href: "/other" }])[0].icon).toBeUndefined();
  });

  it("links the season pages from the list of kinds all year, so they are never left without a link, but from the shortcuts only in season", () => {
    const shortcuts = (markup: string) => markup.slice(0, markup.indexOf("</nav>"));
    expect(render()).toContain('<a href="/seasons/ume">梅の名所</a>');
    expect(shortcuts(render())).not.toContain("/seasons/ume");
    expect(shortcuts(render({}, new Date("2027-02-06T09:00:00+09:00")))).toContain("/seasons/ume");
  });

  it("links the page of all season things, not only flowers, from both the shortcuts and the list of kinds all year", () => {
    const markup = render();
    expect(markup.slice(0, markup.indexOf("</nav>"))).toContain('href="/seasons">');
    expect(markup).toContain('<a href="/seasons">季節の催し</a>');
  });

  it("ends with the cities laid out as on a map, and a link to every region", () => {
    const section = render().split("<h2>地域から探す</h2>")[1];
    expect(section).toMatch(/^<a href="\/areas">すべての地域<\/a>/);
    expect(section).toContain('<a class="app__city-link" href="/areas/tsukuba">つくば市</a><span>催し 3件</span>');
  });

  it("splits the categories under a subheading for each kind, without repeating the kind in every link", () => {
    const markup = render();
    expect([...markup.matchAll(/<h3 class="app__link-heading">(.*?)<\/h3>/g)].map((m) => m[1])).toEqual(["イベント", "公共施設", "公園・スポット", "季節"]);
    expect(markup).not.toMatch(/(イベント|施設|スポット|作業場所)：/);
  });
});
