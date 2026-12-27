import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { EventRow, PlaceRow } from "@/lib/search/mappers";
import { HomeContent, type HomeData } from "./HomeContent";

const event = (public_id: string, name: string): EventRow => ({
  public_id, name, city_name: "つくば市", category_name: "子供向け", venue_name: null, is_free: true, fee_text: null, event_status: "scheduled",
  next_starts_on: "2026-12-26", next_ends_on: "2026-12-26", next_start_time: null, next_end_time: null, audiences: ["小学生"],
  last_verified_at: null, source_names: null, total_count: 1,
});
const place = (public_id: string, name: string): PlaceRow => ({
  public_id, name, city_name: "つくば市", category_name: null, area_names: null, address: null, hours_text: null, fee_text: null,
  is_free: null, amenities: null, last_verified_at: null, source_names: null, total_count: 1,
});

const data: HomeData = {
  weekend: { items: [event("e1", "冬の市")], total: 1 },
  weekendKids: { items: [event("e2", "親子工作")], total: 1 },
  latest: { items: [event("e3", "健康相談")], total: 1 },
  facilities: [place("f1", "中央図書館")],
  spots: [place("s1", "中央公園")],
  cities: [{ slug: "tsukuba", name: "つくば市" }],
  categories: { event: [{ slug: "kids", name: "子供向け" }], facility: [{ slug: "library", name: "図書館" }], spot: [{ slug: "park", name: "公園" }], workspace: [] },
};
const SATURDAY = new Date("2026-12-26T09:00:00+09:00");
const render = (over: Partial<HomeData> = {}, now = SATURDAY) => renderToStaticMarkup(<HomeContent data={{ ...data, ...over }} now={now} />);
const headings = (markup: string) => [...markup.matchAll(/<h2>(.*?)<\/h2>/g)].map((m) => m[1]);

describe("HomeContent", () => {
  it("opens with the shortcuts, then the weekend, and keeps new arrivals below the places, since the order of arrival says nothing about where to go", () => {
    const markup = render();
    expect(markup).toMatch(/^<nav class="bu-shortcuts" aria-label="目的から探す">/);
    expect(headings(markup)).toEqual([
      "今週末のイベント 12/26(土)・27(日)",
      "今週末の子供向けイベント 12/26(土)・27(日)",
      "公共施設",
      "公園・スポット",
      "新着のイベント",
      "種類から探す",
      "地域から探す",
    ]);
  });

  it("names only the days that are left, so on Sunday the heading no longer promises Saturday", () => {
    expect(headings(render({}, new Date("2026-12-27T09:00:00+09:00")))[0]).toBe("今週末のイベント 12/27(日)");
  });

  it("links the children's section to the whole list of this weekend's children's events", () => {
    expect(render()).toContain('<h2>今週末の子供向けイベント 12/26(土)・27(日)</h2><a href="/events?date=weekend&amp;category=kids">すべて見る</a>');
  });

  it("drops the children's section and its shortcut when there is no such event, but keeps the weekend section and points to coming events", () => {
    const empty = { items: [], total: 0 };
    const markup = render({ weekend: empty, weekendKids: empty });
    expect(markup).not.toContain("今週末の子供向けイベント");
    expect(headings(markup)[0]).toBe("今週末のイベント 12/26(土)・27(日)");
    expect(markup).toContain("今週末のイベントはまだありません。");
  });

  it("splits the categories under a subheading for each kind, without repeating the kind in every link", () => {
    const markup = render();
    expect([...markup.matchAll(/<h3 class="app__link-heading">(.*?)<\/h3>/g)].map((m) => m[1])).toEqual(["イベント", "公共施設", "公園・スポット"]);
    expect(markup).not.toMatch(/(イベント|施設|スポット|作業場所)：/);
  });
});
