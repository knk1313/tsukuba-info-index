import { describe, expect, it } from "vitest";
import css from "../site.css?raw";
import source from "./page.tsx?raw";

describe("home page top", () => {
  it("starts straight with the shortcuts and sections, with no lead text or second search box, since the header already has search", () => {
    expect(source).not.toContain("app__hero");
    expect(source).not.toContain("SiteSearch");
    expect(source).not.toMatch(/<p>[^<]*まとめています/);
  });

  it("shows one visible h1 above the sections, styled like other page titles and naming the same three things as the page title in search results", () => {
    expect(source.match(/<h1\b/g)).toHaveLength(1);
    expect(source).toContain('<h1 className="app__page-title app__home-title">\n          つくば周辺の<wbr />\n          イベント・<wbr />\n          公共施設・<wbr />\n          公園を探す\n        </h1>');
    expect(source).not.toContain("app__sr-only");
  });

  it("keeps the same size and spacing as the h1 of other pages, adding nothing but the wrap rule", () => {
    const rule = css.match(/\.app__home-title\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).not.toMatch(/padding|margin|font-size/);
  });

  it("starts the first section right after the title's own bottom margin, as the content of other pages does", () => {
    expect(css).toMatch(/\.app__page-title \+ \.app__section\s*\{\s*margin-top: 0;\s*\}/);
  });

  it("wraps the home title only after つくば周辺の or a ・ on narrow screens, never inside a word", () => {
    const rule = css.match(/\.app__home-title\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toContain("word-break: keep-all");
  });

  it("breaks a long section heading before its dates, not inside a word, and keeps すべて見る on one line beside it on a phone", () => {
    const heading = css.match(/\.app__section-head h2\s*\{([^}]*word-break[^}]*)\}/)?.[1] ?? "";
    expect(heading).toContain("word-break: keep-all");
    expect(heading).toContain("overflow-wrap: anywhere");
    expect(css.match(/\.app__section-head a\s*\{([^}]*)\}/)?.[1]).toContain("white-space: nowrap");
  });

  it("leaves no styles for the removed top block", () => {
    expect(css).not.toContain(".app__hero");
  });

  it("fetches this weekend's events a hundred at a time for both sections, since ended and month-long ones are moved back and year-long programmes left out only after fetching", () => {
    expect(source).toContain("const WEEKEND_CANDIDATES = 100;");
    expect(source).toContain("weekendRows((page) => searchEvents({ ...parseEventQuery({ date: \"weekend\", ...filter }), page }, now, WEEKEND_CANDIDATES))");
    expect(source).toContain("loadWeekend(),");
    expect(source).toContain('loadWeekend({ category: "kids" }),');
  });

  it("keeps the rest of the page when the calendar cannot be read, since the two weeks are an extra way in", () => {
    const code = source.slice(source.indexOf("async function daysAhead"), source.indexOf("\n}\n", source.indexOf("async function daysAhead")));
    expect(code).toContain("unstable_rethrow(error);");
    expect(code).toContain("return [];");
  });

  it("links only the categories that have something to show, for events, facilities, spots and workspaces, since a list with nothing in it is kept out of search results", () => {
    expect(source).toContain("categoriesWithRecords(");
    expect(source).toContain("(await searchEvents(parseEventQuery({ category: c.slug }), now, 1)).total > 0");
    expect(source).toContain('(await searchPlaces(kind, parsePlaceQuery({ category: c.slug }), 1)).total > 0');
  });
});
