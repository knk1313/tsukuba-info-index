import { describe, expect, it } from "vitest";
import eventsPage from "../app/(site)/events/page.tsx?raw";
import { categoryLinkGroups, homeShortcuts, weekendPicks, weekendRows } from "./home";
import type { EventRow } from "./search/mappers";

const park = { slug: "park", name: "公園" };
const childcare = { slug: "childcare", name: "児童館・子育て支援" };
const library = { slug: "library", name: "図書館" };
const culture = { slug: "culture", name: "文化施設" };

describe("homeShortcuts", () => {
  it("puts what a parent looks for on a weekend first, and links each to the list that search engines index", () => {
    expect(homeShortcuts({ weekend: 6, weekendKids: 2, facilities: [library, culture, childcare], spots: [park] })).toEqual([
      { label: "今週末の子供向けイベント", href: "/events?date=weekend&category=kids" },
      { label: "今週末のイベント", href: "/events?date=weekend" },
      { label: "公園", href: "/spots?category=park" },
      { label: "公園マップ", href: "/spots/map" },
      { label: "児童館・子育て支援", href: "/facilities?category=childcare" },
      { label: "図書館", href: "/facilities?category=library" },
    ]);
  });

  it("puts a flower in season right after the weekend, since it answers the same question of where to go now", () => {
    const season = [{ label: "梅の名所", href: "/seasons/ume" }];
    const labels = homeShortcuts({ weekend: 1, weekendKids: 1, facilities: [], spots: [park], season }).map((link) => link.label);
    expect(labels).toEqual(["今週末の子供向けイベント", "今週末のイベント", "梅の名所", "公園", "公園マップ"]);
  });

  it("leaves out every list that would open empty", () => {
    expect(homeShortcuts({ weekend: 1, weekendKids: 0, facilities: [culture], spots: [] })).toEqual([
      { label: "今週末のイベント", href: "/events?date=weekend" },
    ]);
    expect(homeShortcuts({ weekend: 0, weekendKids: 0, facilities: [], spots: [] })).toEqual([]);
  });
});

describe("categoryLinkGroups", () => {
  it("groups the categories by kind, so a link needs no 施設： prefix, and drops a kind without any category", () => {
    expect(categoryLinkGroups({ event: [{ slug: "kids", name: "子供向け" }], facility: [library], spot: [], workspace: [] })).toEqual([
      { label: "イベント", links: [{ label: "子供向け", href: "/events?category=kids" }] },
      { label: "公共施設", links: [{ label: "図書館", href: "/facilities?category=library" }] },
    ]);
  });
});

const row = (public_id: string, next_starts_on: string, next_ends_on: string): EventRow => ({
  public_id, name: public_id, city_name: null, category_name: null, venue_name: null, is_free: null, fee_text: null, event_status: "scheduled",
  next_starts_on, next_ends_on, next_start_time: null, next_end_time: null, audiences: null, last_verified_at: null, source_names: null, total_count: 1,
});
const many = (count: number, from: string, to: string, name: string) => Array.from({ length: count }, (_, i) => row(`${name}${i}`, from, to));
const checkups = (count: number) => many(count, "2026-04-01", "2027-03-31", "checkup");
const saturdays = (count: number) => many(count, "2026-12-26", "2026-12-26", "saturday");

describe("weekendPicks", () => {
  const now = new Date("2026-12-25T09:00:00+09:00");

  it("never picks a programme of 180 days or more, since nobody knows it is held this weekend, not even to fill the section", () => {
    expect(weekendPicks([...checkups(3), ...saturdays(1)], now).map((r) => r.public_id)).toEqual(["saturday0"]);
    expect(weekendPicks(checkups(3), now)).toEqual([]);
  });

  it("still picks a season-long event such as an illumination, which is open every day", () => {
    expect(weekendPicks([row("illumination", "2026-11-28", "2027-02-26")], now)).toHaveLength(1);
  });
});

describe("weekendRows", () => {
  const pages = (rows: EventRow[], size: number) => {
    const asked: number[] = [];
    const load = async (page: number) => {
      asked.push(page);
      return { items: rows.slice((page - 1) * size, page * size), totalPages: Math.max(1, Math.ceil(rows.length / size)) };
    };
    return { asked, load };
  };

  it("reads on while programmes that will not be shown leave fewer than six events, so the section is not empty while others wait on the next page", async () => {
    const { asked, load } = pages([...checkups(10), ...saturdays(8)], 5);
    const { items } = await weekendRows(load);
    expect(asked).toEqual([1, 2, 3, 4]);
    expect(weekendPicks(items, new Date("2026-12-25T09:00:00+09:00"))).toHaveLength(6);
  });

  it("asks only once when the first page already holds six events to show, as on an ordinary weekend", async () => {
    const { asked, load } = pages([...saturdays(6), ...checkups(20)], 10);
    await weekendRows(load);
    expect(asked).toEqual([1]);
  });

  it("stops at the last page when there are not six, and when there is nothing at all", async () => {
    const few = pages([...checkups(7), ...saturdays(1)], 5);
    expect((await weekendRows(few.load)).items).toHaveLength(8);
    expect(few.asked).toEqual([1, 2]);
    const none = pages([], 5);
    expect((await weekendRows(none.load)).items).toEqual([]);
    expect(none.asked).toEqual([1]);
  });
});

describe("the list of this weekend's events", () => {
  it("deliberately keeps the programmes the home page leaves out, because its count and paging come from search_events in the database, and dropping rows after that would make both wrong; the badge 期間中 tells the reader instead", () => {
    expect(eventsPage).not.toMatch(/heldDaysUnknown|weekendPicks|weekendRows/);
    expect(eventsPage).toMatch(/result\.items\.map\(\(row\) => \(\s*<EventCard/);
    expect(eventsPage).toContain("{result.total}件");
  });
});
