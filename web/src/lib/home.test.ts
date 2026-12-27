import { describe, expect, it } from "vitest";
import { categoryLinkGroups, homeShortcuts } from "./home";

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
      { label: "児童館・子育て支援", href: "/facilities?category=childcare" },
      { label: "図書館", href: "/facilities?category=library" },
    ]);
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
