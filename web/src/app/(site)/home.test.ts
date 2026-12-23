import { describe, expect, it } from "vitest";
import css from "../site.css?raw";
import source from "./page.tsx?raw";

describe("home page top", () => {
  it("starts straight with the sections, with no lead text or second search box, since the header already has search", () => {
    expect(source).not.toContain("app__hero");
    expect(source).not.toContain("SiteSearch");
    expect(source).not.toMatch(/<p>[^<]*まとめています/);
  });

  it("shows one visible h1 above the sections, styled like other page titles", () => {
    expect(source.match(/<h1\b/g)).toHaveLength(1);
    expect(source).toContain('<h1 className="app__page-title app__home-title">\n        つくば周辺の<wbr />\n        イベントと施設を探す\n      </h1>');
    expect(source).not.toContain("app__sr-only");
  });

  it("keeps the same size and spacing as the h1 of other pages, adding nothing but the wrap rule", () => {
    const rule = css.match(/\.app__home-title\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).not.toMatch(/padding|margin|font-size/);
  });

  it("starts the first section right after the title's own bottom margin, as the content of other pages does", () => {
    expect(css).toMatch(/\.app__page-title \+ \.app__section\s*\{\s*margin-top: 0;\s*\}/);
  });

  it("wraps the home title only after つくば周辺の on narrow screens, never inside a word", () => {
    const rule = css.match(/\.app__home-title\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toContain("word-break: keep-all");
  });

  it("leaves no styles for the removed top block", () => {
    expect(css).not.toContain(".app__hero");
  });

  it("links the children's events of this weekend first among the links, only while there are some", () => {
    expect(source).toContain('searchEvents(parseEventQuery({ date: "weekend", category: "kids" }), now, 1)');
    expect(source).toMatch(/<ul className="app__links">\s*\{weekendKids\.total > 0 && \(\s*<li>\s*<Link href="\/events\?date=weekend&category=kids">今週末の子供向けイベント<\/Link>/);
  });

  it("links only the categories that have something to show, for events, facilities, spots and workspaces, since a list with nothing in it is kept out of search results", () => {
    expect(source).toContain("categoriesWithRecords(");
    expect(source).toContain("(await searchEvents(parseEventQuery({ category: c.slug }), now, 1)).total > 0");
    expect(source).toContain('(await searchPlaces(kind, parsePlaceQuery({ category: c.slug }), 1)).total > 0');
    expect(source).toContain("<Link href={`/spots?category=${c.slug}`}>スポット：{c.name}</Link>");
    expect(source).toContain("<Link href={`/workspaces?category=${c.slug}`}>作業場所：{c.name}</Link>");
  });
});
