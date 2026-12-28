import { describe, expect, it } from "vitest";
import { homeShortcuts } from "./home";
import { pickShortcuts, spareShortcuts } from "./home-shortcuts";

const park = { slug: "park", name: "公園" };
const facilities = [{ slug: "childcare", name: "児童館・子育て支援" }, { slug: "library", name: "図書館" }];
const seasons = { label: "季節の催し", href: "/seasons" };
const ume = { label: "梅の名所", href: "/seasons/ume" };
const sakura = { label: "桜の名所", href: "/seasons/sakura" };
const parkMap = { label: "公園マップ", href: "/spots/map" };
const spare = spareShortcuts({ events: 8, cities: 10 });

const picked = ({ weekend = 3, weekendKids = 0, flowers = [] as { label: string; href: string }[], map = true, kinds = facilities }) => {
  const links = homeShortcuts({ weekend, weekendKids, facilities: kinds, spots: [park], season: [seasons, ...flowers] }).filter(({ href }) => href !== parkMap.href);
  const at = links.findIndex(({ href }) => href === "/spots?category=park") + 1;
  return pickShortcuts([...links.slice(0, at), ...(map ? [parkMap] : []), ...links.slice(at), ...spare]).map(({ label }) => label);
};

describe("pickShortcuts", () => {
  it("always leaves six, so no tile of the two rows stands empty, whatever the weekend and the season bring", () => {
    for (const weekend of [0, 3])
      for (const weekendKids of [0, 2])
        for (const flowers of [[], [ume], [ume, sakura], [sakura]])
          for (const map of [true, false]) expect(picked({ weekend, weekendKids: weekend && weekendKids, flowers, map })).toHaveLength(6);
  });

  it("shows this weekend, the season, the parks, the library and the children's centres on an ordinary week, in the order given", () => {
    expect(picked({})).toEqual(["今週末のイベント", "季節の催し", "公園", "公園マップ", "児童館・子育て支援", "図書館"]);
  });

  it("gives way to what is on only now, first the list of parks, whose map leads to the same parks, then the children's centres, then the library", () => {
    expect(picked({ weekendKids: 2 })).toEqual(["今週末の子供向けイベント", "今週末のイベント", "季節の催し", "公園マップ", "児童館・子育て支援", "図書館"]);
    expect(picked({ weekendKids: 2, flowers: [ume] })).toEqual(["今週末の子供向けイベント", "今週末のイベント", "季節の催し", "梅の名所", "公園マップ", "図書館"]);
    expect(picked({ weekendKids: 2, flowers: [ume, sakura] })).toEqual(["今週末の子供向けイベント", "今週末のイベント", "季節の催し", "梅の名所", "桜の名所", "公園マップ"]);
  });

  it("keeps the list of parks in place of the map where there is no map", () => {
    expect(picked({ weekendKids: 2, flowers: [ume, sakura], map: false }).at(-1)).toBe("公園");
  });

  it("fills up with the regions and then all coming events only when fewer than six are left, and never with a list that would open empty", () => {
    expect(picked({ weekend: 0 })).toEqual(["季節の催し", "公園", "公園マップ", "児童館・子育て支援", "図書館", "地域から探す"]);
    expect(picked({ weekend: 0, map: false }).slice(-2)).toEqual(["地域から探す", "これからのイベント"]);
    expect(spareShortcuts({ events: 0, cities: 0 })).toEqual([]);
  });

  it("falls back to one full row when even those do not make six, and shows one or two as they are", () => {
    const links = [seasons, ume, sakura, parkMap, ...spare];
    expect(pickShortcuts(links.slice(0, 5))).toEqual(links.slice(0, 3));
    expect(pickShortcuts(links.slice(0, 2))).toEqual(links.slice(0, 2));
    expect(pickShortcuts([])).toEqual([]);
  });
});
