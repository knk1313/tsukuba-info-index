import { describe, expect, it } from "vitest";
import css from "../site.css?raw";
import source from "./page.tsx?raw";

describe("home page top", () => {
  it("starts straight with the sections, with no lead text or second search box, since the header already has search", () => {
    expect(source).not.toContain("app__hero");
    expect(source).not.toContain("SiteSearch");
    expect(source).not.toMatch(/<p>[^<]*まとめています/);
  });

  it("keeps one h1 for search engines and screen readers, hidden from view", () => {
    expect(source.match(/<h1\b/g)).toHaveLength(1);
    expect(source).toContain('<h1 className="app__sr-only">つくば周辺のイベントと施設を探す</h1>');
  });

  it("hides text visually without removing it from the accessibility tree", () => {
    const rule = css.match(/\.app__sr-only\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toContain("position: absolute");
    expect(rule).toContain("clip-path: inset(50%)");
    expect(rule).not.toMatch(/display:\s*none|visibility:\s*hidden/);
  });

  it("leaves no styles for the removed top block", () => {
    expect(css).not.toContain(".app__hero");
  });
});
