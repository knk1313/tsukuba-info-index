import { describe, expect, it, vi } from "vitest";
import regionPages from "../../app/_site/RegionPages.tsx?raw";
import { regionListMetadata } from "../../app/_site/RegionPages";
import { listLanding } from "./metadata";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));

vi.mock("@/lib/search/repository", () => ({
  listRegions: async () => [
    { slug: "tsukuba", name: "つくば市", region_type: "city", description: null },
    { slug: "tsukubamirai", name: "つくばみらい市", region_type: "city", description: null },
    { slug: "tsukuba-station", name: "つくば駅周辺", region_type: "area", description: null },
  ],
  regionCounts: async (slug: string) => [
    { kind: "facility", category_slug: "library", category_name: "図書館", count: 5 },
    { kind: "workspace", category_slug: "coworking", category_name: "コワーキングスペース", count: 2 },
    { kind: "workspace", category_slug: "study-room", category_name: "自習スペース", count: slug === "tsukuba" ? 6 : 3 },
  ],
}));

const metadata = (slug: string, kind: string, category?: string) =>
  regionListMetadata(Promise.resolve({ slug, kind, category }), Promise.resolve({}));

describe("the search result of a region's study and work places", () => {
  it("says 自習室, 勉強スペース and コワーキングスペース in the title, and the number of places in the description", async () => {
    const page = await metadata("tsukuba", "workspaces");
    expect(page.title).toBe("つくば市の自習室・勉強スペース・コワーキングスペース一覧 | つくばについて");
    expect(page.description).toBe(
      "つくば市の自習室・勉強スペース・コワーキングスペースを8件まとめています。出典と最終確認日時つきで、公式サイトの情報を確かめられます。",
    );
  });

  it("keeps the city beside an area's name", async () => {
    expect((await metadata("tsukuba-station", "workspaces")).title).toBe("つくば駅周辺（つくば市）の自習室・勉強スペース・コワーキングスペース一覧 | つくばについて");
  });

  it("puts both 自習室 and 勉強スペース, since the list holds rooms and also free seats that are not rooms, and neither word alone is true of all of them", async () => {
    const page = await metadata("tsukuba", "workspaces", "study-room");
    expect(page.title).toBe("つくば市の自習室・勉強スペース一覧 | つくばについて");
    expect(page.description).toContain("つくば市の自習室・勉強スペースを6件まとめています。");
  });

  it("keeps the title of つくば市, the only city with both kinds, within 30 characters before the site name, and every other city's within 30 while it has study places only", async () => {
    const length = async (slug: string, category?: string) => String((await metadata(slug, "workspaces", category)).title).split(" | ")[0].length;
    for (const category of [undefined, "study-room", "coworking"]) expect(await length("tsukuba", category), String(category)).toBeLessThanOrEqual(30);
    expect(await length("tsukubamirai", "study-room")).toBeLessThanOrEqual(30);
    expect(await length("tsukubamirai")).toBe(31);
  });

  it("says that a list is for study and work only where its name does not say so", async () => {
    expect((await metadata("tsukuba", "workspaces", "coworking")).description).toContain("つくば市で勉強や仕事に使えるコワーキングスペースを2件まとめています。");
  });

  it("uses the same words for the list of all cities, in its title, heading and description", () => {
    const landing = listLanding({ category: "study-room" }, { subject: null, categories: [{ slug: "study-room", name: "自習スペース" }], weekend: null });
    expect(landing).toEqual({
      query: "category=study-room",
      heading: "自習室・勉強スペースを探す",
      title: "つくば周辺の自習室・勉強スペース",
      lead: "つくば市と周辺の市町村の自習室・勉強スペース",
      tail: "を、市町村や設備で探せます。出典と最終確認日時つきです。",
    });
  });

  it("does not change the other lists of the region, so their results can still be compared", async () => {
    const page = await metadata("tsukuba", "facilities");
    expect(page.title).toBe("つくば市の公共施設一覧 | つくばについて");
    expect(page.description).toBe("つくば市の公共施設を5件まとめています。出典と最終確認日時つきで、公式サイトの情報を確かめられます。");
  });

  it("uses the same words in the page heading as in the title, so the page reads as the one that was searched for", () => {
    expect(regionPages.match(/regionListLabel\(/g)).toHaveLength(2);
    expect(regionPages).not.toMatch(/[^n]listLabel\(/);
  });
});
