import { describe, expect, it } from "vitest";
import page from "../../_site/SeasonPage.tsx?raw";
import { SEASON_GUIDES, seasonPath } from "@/lib/seasons";
import { regionMetadata } from "@/lib/seo/metadata";

const routes = import.meta.glob("./*/page.tsx");

describe("season page routes", () => {
  it("has exactly one route for each guide, so the sitemap and the links never lead to a 404", () => {
    expect(Object.keys(routes).sort()).toEqual(SEASON_GUIDES.map((guide) => `.${seasonPath(guide).replace("/seasons", "")}/page.tsx`).sort());
  });

  it("is indexed all year under its own address, since it has to be known before the season starts", () => {
    expect(page).toContain("return regionMetadata(seasonPath(guide), seasonTitle(guide, new Date()), guide.description, true);");
    const meta = regionMetadata("/seasons/ume", "梅", "説明", true);
    expect(meta.alternates?.canonical).toBe("/seasons/ume");
    expect(meta.robots).toBeUndefined();
  });

  it("is cached as long as other public pages and refreshed with them, so the year leaves the heading minutes after a festival ends", () => {
    const body = page.slice(page.indexOf("async function SeasonOfDay"), page.indexOf("function FestivalBlock"));
    expect(body.indexOf('"use cache";')).toBeLessThan(body.indexOf("new Date()"));
    expect(body).toContain("cacheLife(PUBLIC_CACHE_LIFE);");
    expect(body).toContain("cacheTag(PUBLIC_DATA_TAG);");
  });
});
