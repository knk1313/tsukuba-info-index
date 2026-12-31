import { describe, expect, it } from "vitest";
import { calendarMetadata } from "@/app/_site/Calendar";
import { placeFilterGroups, unknownAmenityNote } from "@/app/_site/filters";
import { facilityIndexMetadata } from "@/app/_site/FacilityIndex";
import { metadata as home } from "@/app/layout";
import { PLACE_KINDS } from "@/lib/places";
import { OG_IMAGE, SITE_NAME, openToSearchEngines, siteUrl } from "@/lib/seo/config";
import { isImpossiblePath } from "@/lib/seo/paths";
import { regionCategoryKeys } from "@/lib/seo/region-gate";
import { SITE } from "@/site";
import { MENU, NOT_FOUND_LINKS } from "@/site/menu";
import { KINDS, KIND_ADDED_BY_HAND } from "@/site/sections";
import { currentItem } from "@/area/SiteHeader";

describe("the words of this site in the files it shares with the other sites", () => {
  it("are the ones the pages had before the files were shared, letter by letter, since their effect in search results is measured until 2027-01-27", () => {
    expect(home.title).toEqual({ absolute: "つくばについて｜つくば周辺のイベント・公共施設・公園を探す" });
    expect(home.description).toBe("つくば市と土浦市、守谷市など周辺の市町村のイベント、図書館や公民館などの公共施設、公園を、出典と最終確認日時つきで探せます。");
    expect([SITE_NAME, OG_IMAGE.alt, SITE.authRealm, SITE.prefecture, SITE.around]).toEqual(["つくばについて", "つくばについて", "tsukuba-about", "茨城県", "つくば周辺"]);
    expect([SITE.mapPages, SITE.mapThings]).toEqual(["梅と桜の名所、公園マップ、公共施設、公園・スポット、作業場所", "名所、公園、施設"]);
  });

  it("name the cities of the calendar and the kinds of the list of facilities as before", () => {
    const calendar = calendarMetadata(new Date("2026-12-31T12:00:00+09:00"));
    expect(String(calendar.title)).toContain("つくば周辺のイベントカレンダー");
    expect(calendar.description).toContain("につくば市、土浦市、守谷市など周辺の市町村で開かれるイベントの日程。");
    expect(SITE.calendarLongHeading).toBe("長期の展示など");
    expect(facilityIndexMetadata([]).description).toBe("つくば市と周辺の市町村の公共施設の一覧。");
  });
});

describe("the address of this site", () => {
  it("is known without a setting, and no address that the host gives takes its place", () => {
    expect(siteUrl({})).toBe("https://tsukuba-about.com");
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "tsukuba-info-index.vercel.app" })).toBe("https://tsukuba-about.com");
    expect(siteUrl({ SITE_URL: "https://example.org/" })).toBe("https://example.org");
  });

  it("never keeps the site out of search engines, on any deployment", () => {
    for (const env of [{}, { SITE_URL: "http://localhost:3000" }, { SITE_URL: "https://tsukuba-info-index.vercel.app" }]) expect(openToSearchEngines(env)).toBe(true);
  });
});

describe("the pages that only this site has", () => {
  it("stand in the menu: the season page next to the events, since both answer what is on now, and the work places before the regions", () => {
    expect(MENU.map(({ label }) => label)).toEqual(["イベント", "季節", "公共施設", "公園・スポット", "作業場所", "地域"]);
    expect(NOT_FOUND_LINKS.map(({ label }) => label)).toEqual(["イベント", "公共施設", "公園・スポット", "作業場所", "地域から探す"]);
    for (const path of ["/seasons", "/seasons/ume"]) expect(currentItem(MENU, path)).toBe("/seasons");
  });

  it("are work places, a kind of their own, whose lists by city and by category are known, and which people add by hand", () => {
    expect(KINDS).toEqual(["event", "facility", "spot", "workspace"]);
    expect(KIND_ADDED_BY_HAND).toBe("workspace");
    expect(isImpossiblePath("/areas/tsukuba/workspaces/study-room")).toBe(false);
    expect(regionCategoryKeys([{ kind: "workspace", category_slug: "coworking", category_name: "コワーキングスペース", count: 1 }])).toEqual(["workspaces/coworking"]);
  });

  it("have filters of their own, for the fee too, and none for play equipment", () => {
    expect(PLACE_KINDS.workspace.amenityFilters).toEqual(["wifi", "power", "food_allowed", "private_room"]);
    expect(placeFilterGroups([], [], PLACE_KINDS.workspace).map(({ name }) => name)).toContain("fee");
    expect(unknownAmenityNote(PLACE_KINDS.workspace, ["food_allowed"])).toBe("「飲食」の情報がない作業場所は、結果に含めていません。");
  });
});
