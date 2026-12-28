import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { EventRow, PlaceRow } from "@/lib/search/mappers";
import { calendarDays } from "@/lib/calendar";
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
const data: HomeData = {
  days,
  weekend: { items: [event("e1", "冬の市")] },
  weekendKids: { items: [event("e2", "親子工作")] },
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
      "今週末の子供向けイベント 12/26(土)・27(日)",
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

  it("shows this weekend's own events first, then ones that run longer than a month, then ones already over, and keeps six, leaving out a programme that runs all year", () => {
    const dated = (id: string, from: string, to: string, end: string | null = null): EventRow => ({
      ...event(id, id), next_starts_on: from, next_ends_on: to, next_start_time: end ? "10:00:00" : null, next_end_time: end,
    });
    const items = [
      dated("year", "2026-04-01", "2027-03-31"),
      dated("season", "2026-11-28", "2027-02-26"),
      dated("over", "2026-12-26", "2026-12-26", "11:00:00"),
      ...["a", "b", "c", "d"].map((id) => dated(id, "2026-12-26", "2026-12-27")),
      dated("month", "2026-12-01", "2026-12-31"),
    ];
    const markup = render({ weekend: { items } }, new Date("2026-12-26T15:00:00+09:00"));
    const section = markup.slice(0, markup.indexOf("今週末の子供向けイベント 12"));
    expect([...section.matchAll(/href="\/events\/(\w+)"/g)].map((m) => m[1])).toEqual(["a", "b", "c", "d", "month", "season"]);
  });

  it("links the children's section to the whole list of this weekend's children's events", () => {
    expect(render()).toContain('<h2>今週末の子供向けイベント 12/26(土)・27(日)</h2><a href="/events?date=weekend&amp;category=kids">すべて見る</a>');
  });

  it("drops the children's section and its shortcut when there is no such event, but keeps the weekend section and points to coming events", () => {
    const empty = { items: [] };
    const markup = render({ weekend: empty, weekendKids: empty });
    expect(markup).not.toContain("今週末の子供向けイベント");
    expect(headings(markup)[1]).toBe("今週末のイベント 12/26(土)・27(日)");
    expect(markup).toContain("今週末のイベントはまだありません。");
  });

  it("treats a weekend with nothing but year-long programmes as one without events: no children's section, no shortcut to either list, and the usual pointer to coming events", () => {
    const programmes = { items: [{ ...event("p1", "1歳6か月児健康診査"), next_starts_on: "2026-04-01", next_ends_on: "2027-03-31" }] };
    const markup = render({ weekend: programmes, weekendKids: programmes });
    expect(markup).toContain("今週末のイベントはまだありません。");
    expect(markup).not.toContain("1歳6か月児健康診査");
    expect(markup).not.toContain("今週末の子供向けイベント");
    expect(markup.slice(0, markup.indexOf("</nav>"))).not.toContain("今週末");
  });

  it("gives every shortcut its own icon, whichever of them the season and the weekend bring out, hidden from screen readers since the text says the same", () => {
    const categories = { ...data.categories, facility: [{ slug: "childcare", name: "児童館・子育て支援" }, { slug: "library", name: "図書館" }] };
    const markup = render({ categories, weekendKids: { items: [event("e2", "親子工作")] } }, new Date("2027-02-27T09:00:00+09:00"));
    const links = [...markup.slice(0, markup.indexOf("</nav>")).matchAll(/<a [^>]*>(.*?)<\/a>/g)].map((m) => m[1]);
    expect(links.map((link) => link.replace(/<[^>]*>/g, ""))).toEqual([
      "今週末の子供向けイベント",
      "今週末のイベント",
      "季節の催しと花",
      "梅の名所",
      "桜の名所",
      "公園",
      "公園マップ",
      "児童館・子育て支援",
      "図書館",
    ]);
    const icons = links.map((link) => link.match(/^<svg[^>]*aria-hidden="true"[^>]*>(.*?)<\/svg>/)?.[1]);
    expect(icons.every(Boolean)).toBe(true);
    expect(new Set(icons).size).toBe(links.length);
  });

  it("has an icon ready for the map of parks and the calendar, unlike any other, so they fit in once they are linked", () => {
    const hrefs = ["/spots/map", "/calendar", "/events?date=weekend", "/spots?category=park"];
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
    expect(markup).toContain('<a href="/seasons">季節の催しと花</a>');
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
