import { describe, expect, it } from "vitest";
import repository from "@/lib/search/repository.ts?raw";
import source from "./sitemap.ts?raw";

describe("sitemap", () => {
  it("lists the weekend list and each category list only while it has something to show, since an empty one is kept out of search results", () => {
    expect(source).toContain('if ((await searchEvents(parseEventQuery({ date: "weekend" }), now, 1)).total > 0) urls.push("/events?date=weekend");');
    expect(source).toContain("if ((await list.total(category.slug)).total > 0) urls.push(`${list.path}?category=${category.slug}`);");
  });

  it("lists the children's events of this weekend only while there are some", () => {
    expect(source).toContain('if ((await searchEvents(parseEventQuery({ date: "weekend", category: "kids" }), now, 1)).total > 0) urls.push("/events?date=weekend&category=kids");');
  });

  it("escapes & in the address of a list with two conditions, since Next.js writes addresses as they are and a bare & breaks the whole XML file", () => {
    expect(source).toContain('landings.map((path) => ({ url: absoluteUrl(path).replaceAll("&", "&amp;") }))');
  });

  it("covers the category lists of events, facilities, spots and workspaces, the same four kinds the top page links", () => {
    expect(source).toContain('{ path: "/events", kind: "event"');
    expect(source).toContain('(["facility", "spot", "workspace"] as const)');
  });

  it("lists the workspaces page, and the detail pages of workspaces come from the same list of public records as other places", () => {
    expect(source).toContain('"/spots", "/workspaces", "/areas"');
    expect(repository).toContain('const SITEMAP_KINDS = ["event", "facility", "spot", "workspace"];');
  });

  it("lists the park map only while there is a park to put on it", () => {
    expect(source).toContain('if ((await searchPlaces("spot", parsePlaceQuery({ category: "park" }), 1)).total > 0) urls.push(PARK_MAP_PATH);');
  });

  it("lists the page of every public facility only while there is one, with no lastmod", () => {
    expect(source).toContain('if ((await searchPlaces("facility", parsePlaceQuery({}), 1)).total > 0) urls.push(FACILITY_INDEX_PATH);');
  });

  it("lists the page of all season things, which always has at least the flowers", () => {
    expect(source).toContain('"/areas", "/seasons"]');
  });

  it("lists the calendar, whose address stays the same while its months move on", () => {
    expect(source).toContain('["/", "/events", "/calendar", "/facilities"');
  });

  it("lists every season page all year with the day its facts were checked, since the pages exist before the season so that search engines know them in time", () => {
    expect(source).toContain("...SEASON_GUIDES.map((guide) => ({ url: absoluteUrl(seasonPath(guide)), lastModified: guide.checkedAt })),");
  });

  it("is made when it is asked for and not by the build, since the list of the day of the release comes back whenever nobody asked for it in an hour, and a search engine would miss the pages added since", () => {
    expect(source).toContain("  await connection();\n  return currentSitemap();");
  });

  it("is rebuilt at most once an hour for all servers together, so the checks above do not run on every request", () => {
    expect(source).toMatch(/async function currentSitemap\(\)[^{]*\{\n  "use cache: remote";\n  cacheLife\("hours"\);/);
  });
});
