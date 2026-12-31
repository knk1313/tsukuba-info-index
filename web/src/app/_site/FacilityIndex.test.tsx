import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { FacilityRow } from "@/lib/facilities";
import repository from "@/lib/search/repository.ts?raw";
import places from "./PlacePages.tsx?raw";
import region from "./RegionPages.tsx?raw";
import css from "./FacilityIndex.css?raw";
import siteCss from "@/area/page.css?raw";
import source from "./FacilityIndex.tsx?raw";
import { FacilityIndexContent, facilityIndexMetadata } from "./FacilityIndex";

const tsukuba = { slug: "tsukuba", name: "つくば市", sort_order: 10 };
const moriya = { slug: "moriya", name: "守谷市", sort_order: 50 };
const library = { slug: "library", name: "図書館", sort_order: 10 };
const childcare = { slug: "childcare", name: "児童館・子育て支援", sort_order: 45 };
const LONG = "つくば市立中央図書館併設子育て総合支援センターみんなのひろば";
const rows: FacilityRow[] = [
  { public_id: "a000000001", name: "中央図書館", cities: tsukuba, categories: library },
  { public_id: "a000000002", name: LONG, cities: tsukuba, categories: childcare },
  { public_id: "a000000003", name: "守谷中央図書館", cities: moriya, categories: library },
];
const html = (list: readonly FacilityRow[] = rows) => renderToStaticMarkup(<FacilityIndexContent facilities={list} />);
const texts = (markup: string, tag: string) => [...markup.matchAll(new RegExp(`<${tag}[^>]*>(.*?)</${tag}>`, "g"))].map((m) => m[1]);

describe("the page of every public facility", () => {
  it("links every facility once from the page itself with a plain link, so search engines and people who know only the town have a way to each of them", () => {
    expect([...html().matchAll(/<a href="\/facilities\/([0-9a-f]{10})"/g)].map((m) => m[1])).toEqual(["a000000001", "a000000002", "a000000003"]);
    expect(source).not.toMatch(/"use client"|from "next\/link"/);
  });

  it("goes from one h1 to the cities as h2 and the categories as h3", () => {
    expect([...html().matchAll(/<h[1-6][^>]*>(.*?)<\/h([1-6])>/g)].map(([, text, level]) => `${level} ${text}`)).toEqual([
      "1 つくば周辺の公共施設一覧",
      "2 つくば市（2件）",
      "3 図書館",
      "3 児童館・子育て支援",
      "2 守谷市（1件）",
      "3 図書館",
    ]);
  });

  it("starts with a link to each city and its number of facilities, straight after the h1 with no paragraph between them", () => {
    const markup = html();
    expect(markup).toContain('</h1><nav class="bu-shortcuts" aria-label="市町村">');
    expect(texts(markup.slice(markup.indexOf("<nav class=\"bu-shortcuts"), markup.indexOf("<section")), "a")).toEqual(["つくば市 2件", "守谷市 1件"]);
    for (const [, id] of markup.matchAll(/href="#([^"]+)"/g)) expect(markup.split(`id="${id}"`)).toHaveLength(2);
  });

  it("keeps the full name in the page and cuts it by style alone, so every row has the height of one line, at least 44px", () => {
    expect(html()).toContain(`>${LONG}</a>`);
    const link = css.match(/\.app__name-list a \{([^}]*)\}/)?.[1];
    for (const line of ["overflow: hidden;", "text-overflow: ellipsis;", "white-space: nowrap;", "min-height: 44px;"]) expect(link).toContain(line);
    expect(css).not.toContain("border-bottom");
  });

  it("never lets a long name widen the column past the screen, since a grid column without a limit grows with a line that cannot wrap", () => {
    expect(siteCss).toMatch(/\.app__link-groups \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
  });

  it("looks like the other lists of links, blue and underlined, and turns to the visited colour", () => {
    expect(css).toMatch(/\.app__name-list a \{[^}]*color: var\(--color-link\);[^}]*text-decoration: underline;/);
    expect(css).toMatch(/\.app__name-list a:visited \{[^}]*color: var\(--color-link-visited\);/);
  });

  it("draws the focus ring inside the link, since the link itself cuts off whatever lies outside it", () => {
    expect(css).toMatch(/\.app__name-list a:focus-visible \{[^}]*outline-offset: -2px;/);
  });

  it("has the breadcrumbs of the public facilities, on the page and as structured data", () => {
    expect(html()).toContain('"@type":"BreadcrumbList"');
    expect(html()).toContain('/facilities/all"');
    expect(html()).toMatch(/<a[^>]*href="\/facilities"[^>]*>公共施設<\/a>/);
  });

  it("says in the title what sets it apart from the list to search in, and in the description only the number and the kinds it has", () => {
    const meta = facilityIndexMetadata(rows);
    expect(meta.title).toBe("つくば周辺の公共施設一覧（市町村別） | つくばについて");
    expect(meta.description).toBe("つくば市と周辺の市町村の公共施設3件の一覧。図書館、児童館・子育て支援を市町村ごとに並べています。");
    expect(meta.alternates?.canonical).toBe("/facilities/all");
    expect(meta.openGraph).toMatchObject({ url: "/facilities/all", title: meta.title });
    expect(meta.robots).toBeUndefined();
  });

  it("stays out of search results and says so in one line when there is no facility at all", () => {
    const meta = facilityIndexMetadata([]);
    expect(meta.robots).toEqual({ index: false, follow: true });
    expect(meta.description).toBe("つくば市と周辺の市町村の公共施設の一覧。");
    expect(html([])).toContain("公共施設はまだありません。");
    expect(html([])).not.toContain("<nav class=\"bu-shortcuts");
  });

  it("lets a failed read fail the page, as the park map does, so the last good page stays in the cache and an outage never shows or stores an empty list", () => {
    expect(source).toContain("<FacilityIndexContent facilities={await listFacilities()} />");
    expect(source).not.toMatch(/catch/);
    const read = repository.slice(repository.indexOf("async function loadListFacilities"), repository.indexOf("export async function placePosition"));
    expect(read).toContain('if (error) fail("entities", error);');
  });

  it("reads only facilities that are public, and page by page, since one answer of the database stops at 1,000 rows without saying so", () => {
    const read = repository.slice(repository.indexOf("async function loadListFacilities"), repository.indexOf("export async function placePosition"));
    expect(read).toContain('.in("status", ["published", "stale"])\n      .eq("kind", "facility")\n      .order("public_id")\n      .range(from, from + pageSize - 1);');
    expect(read).toContain("if (rows.length < pageSize) return all;");
  });

  it("is linked from the regions beside the cities, only when a city has a facility, which the counts already read there tell", () => {
    expect(region).toContain('const hasFacilities = counts.flat().some(({ kind, count }) => kind === "facility" && Number(count) > 0);');
    expect(region).toContain("links={hasFacilities ? [{ label: FACILITY_INDEX_LABEL, href: FACILITY_INDEX_PATH }] : []}");
  });

  it("is not linked from the lists and details of facilities before 2027-01-25, because the changes made to them until then are still being measured", () => {
    expect(places).not.toMatch(/facilities\/all|FACILITY_INDEX/);
  });
});
