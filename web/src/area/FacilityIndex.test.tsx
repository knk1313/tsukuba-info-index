import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import css from "./FacilityIndex.css?raw";
import { FacilityIndex, type FacilityIndexCity } from "./FacilityIndex";

const cities: FacilityIndexCity[] = [{ slug: "center", name: "中央", count: 1, kinds: [{ slug: "library", name: "図書館", facilities: [{ id: "a", name: "中央図書館", href: "/facilities/a" }] }] }];
const html = (list = cities) => renderToStaticMarkup(<FacilityIndex title="施設一覧" breadcrumbs={[{ label: "ホーム", href: "/" }, { label: "一覧" }]} jumpLabel="地区" cities={list} />);

describe("the list of facility names", () => {
  it("jumps to each area from the top, under the label the site gives", () => {
    expect(html()).toContain('aria-label="地区"');
    expect(html()).toContain('href="#center"');
    expect(html()).toContain("<h2>中央（1件）</h2>");
    expect(html()).toContain('<a href="/facilities/a">中央図書館</a>');
  });

  it("says so in one line when there is no facility", () => {
    expect(html([])).toContain("公共施設はまだありません。");
  });

  it("looks like the other lists of links, blue and underlined, and turns to the visited colour", () => {
    expect(css).toMatch(/\.app__name-list a \{[^}]*color: var\(--color-link\);[^}]*text-decoration: underline;/);
    expect(css).toMatch(/\.app__name-list a:visited \{[^}]*color: var\(--color-link-visited\);/);
  });

  it("draws the focus ring inside the link, since the link itself cuts off whatever lies outside it", () => {
    expect(css).toMatch(/\.app__name-list a:focus-visible \{[^}]*outline-offset: -2px;/);
  });
});
