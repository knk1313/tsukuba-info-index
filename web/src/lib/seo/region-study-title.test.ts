import { describe, expect, it, vi } from "vitest";
import regionPages from "../../app/_site/RegionPages.tsx?raw";
import { regionListMetadata } from "../../app/_site/RegionPages";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));

vi.mock("@/lib/search/repository", () => ({
  listRegions: async () => [
    { slug: "tsukuba", name: "つくば市", region_type: "city", description: null },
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
  it("says 自習スペース and コワーキングスペース in the title, and that they are for study and work, with the number of places", async () => {
    const page = await metadata("tsukuba", "workspaces");
    expect(page.title).toBe("つくば市の自習スペース・コワーキングスペース一覧 | つくばについて");
    expect(page.description).toBe(
      "つくば市で勉強や仕事に使える自習スペース・コワーキングスペースを8件まとめています。出典と最終確認日時つきで、公式サイトの情報を確かめられます。",
    );
  });

  it("keeps the city beside an area's name", async () => {
    expect((await metadata("tsukuba-station", "workspaces")).title).toBe("つくば駅周辺（つくば市）の自習スペース・コワーキングスペース一覧 | つくばについて");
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
