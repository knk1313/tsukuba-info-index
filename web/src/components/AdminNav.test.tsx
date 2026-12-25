import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ADMIN_NAV_LAYOUTS, AdminNav, type AdminNavItem } from ".";
import css from "./AdminNav.css?raw";
import { mediaBlock, minifyCss, sameRulesAt, styleTags } from "./mediaBlock.testing";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

const items: AdminNavItem[] = [
  { id: "review", label: "確認待ち", href: "/settings/review", count: 42 },
  { id: "events", label: "イベント", href: "/settings/events", count: 0 },
  { id: "places", label: "施設", href: "/settings/places" },
];

describe("AdminNav", () => {
  it("is a navigation landmark with a plain link for every item", () => {
    const markup = html(<AdminNav layout="vertical" items={items} current="events" />);
    expect(markup).toMatch(/^<nav class="bu-adminnav bu-adminnav--vertical" aria-label="管理メニュー">/);
    expect(markup.match(/<a /g)).toHaveLength(3);
  });

  it("marks only the current page with aria-current=page", () => {
    const markup = html(<AdminNav layout="vertical" items={items} current="events" />);
    expect(markup.match(/aria-current="page"/g)).toHaveLength(1);
    expect(markup).toMatch(/href="\/settings\/events" aria-current="page"/);
  });

  it("marks nothing as current when the current id matches no item", () => {
    expect(html(<AdminNav items={items} current="nope" />)).not.toContain("aria-current");
  });

  it("shows a count badge with words for screen readers, and digit grouping for large counts", () => {
    expect(html(<AdminNav items={items} />)).toContain(
      '<span class="bu-adminnav__count"><span aria-hidden="true">42</span><span class="bu-adminnav__sr">（42件）</span></span>',
    );
    expect(html(<AdminNav items={[{ ...items[0], count: 1234 }]} />)).toContain(">1,234<");
  });

  it("leaves the badge off when the count is zero or missing", () => {
    expect(html(<AdminNav items={items.slice(1)} />)).not.toContain("bu-adminnav__count");
  });

  it("offers an automatic layout plus fixed vertical, horizontal and collapsed ones", () => {
    expect(ADMIN_NAV_LAYOUTS).toEqual(["auto", "vertical", "horizontal", "collapsed"]);
  });

  it("in the vertical and horizontal layouts renders only the list, with no disclosure", () => {
    for (const layout of ["vertical", "horizontal"] as const) expect(html(<AdminNav layout={layout} items={items} />), layout).not.toContain("<details");
    expect(html(<AdminNav layout="collapsed" items={items} />)).not.toMatch(/<\/details>.*<ul/);
  });

  it("in the collapsed layout puts the list in the same details disclosure as NavMenu, opening from the left edge like a sidebar, so it opens without JavaScript", () => {
    const markup = html(<AdminNav layout="collapsed" items={items} current="events" />);
    expect(markup).toMatch(/^<nav class="bu-adminnav bu-adminnav--collapsed" aria-label="管理メニュー"><details class="bu-navdisclosure bu-navdisclosure--start bu-adminnav__collapsed">/);
    expect(markup).toMatch(/<div class="bu-navdisclosure__panel"><ul class="bu-adminnav__list">/);
    expect(markup.match(/<a /g)).toHaveLength(3);
    expect(markup.match(/aria-current="page"/g)).toHaveLength(1);
    expect(markup).not.toContain("aria-expanded");
  });

  it("in the collapsed layout shows the total of the counts beside the closed button, and each item's own count inside the panel", () => {
    const markup = html(<AdminNav layout="collapsed" items={[...items, { id: "x", label: "X", href: "/x", count: 36 }]} />);
    expect(markup).toContain('aria-label="メニューを開く（要対応 78件）"');
    expect(markup).toContain('<span class="bu-adminnav__total" aria-hidden="true">要対応<span class="bu-adminnav__count">78</span></span></summary>');
    expect(markup).toContain(">42<");
    expect(markup).toContain(">36<");
  });

  it("leaves an item with inTotal={false} out of the total, for a count that is only a size and not work to do, while its own badge stays", () => {
    const articles: AdminNavItem = { id: "articles", label: "記事", href: "/settings", count: 36, inTotal: false };
    const markup = html(<AdminNav layout="collapsed" items={[articles, ...items]} />);
    expect(markup).toContain('aria-label="メニューを開く（要対応 42件）"');
    expect(markup).toContain(">36<");
    expect(html(<AdminNav layout="collapsed" items={[articles]} />)).not.toContain("bu-adminnav__total");
  });

  it("names the total with totalLabel and groups its digits", () => {
    const markup = html(<AdminNav layout="collapsed" totalLabel="未処理" items={[{ ...items[0], count: 1234 }]} />);
    expect(markup).toContain('aria-label="メニューを開く（未処理 1,234件）"');
    expect(markup).toContain('未処理<span class="bu-adminnav__count">1,234</span>');
  });

  it("leaves the total off, and names the button plainly, when no item has a count above zero", () => {
    const markup = html(<AdminNav layout="collapsed" items={items.slice(1)} />);
    expect(markup).toContain('aria-label="メニューを開く"');
    expect(markup).not.toContain("bu-adminnav__total");
  });

  it("shows the total only in the collapsed form, never in the vertical or horizontal lists", () => {
    for (const layout of ["vertical", "horizontal"] as const) expect(html(<AdminNav layout={layout} items={items} />), layout).not.toContain("bu-adminnav__total");
  });

  it("in the auto layout renders both the vertical list and the collapsed disclosure, and the style sheet shows exactly one of them at any width", () => {
    const markup = html(<AdminNav items={items} current="events" />);
    expect(markup).toMatch(/^<nav class="bu-adminnav bu-adminnav--auto bu-adminnav--bp-640" aria-label="管理メニュー"><ul class="bu-adminnav__list">/);
    expect(markup).toContain('<details class="bu-navdisclosure bu-navdisclosure--start bu-adminnav__collapsed">');
    expect(markup.match(/aria-current="page"/g)).toHaveLength(2);
    expect(css).toMatch(/\.bu-adminnav--auto \.bu-adminnav__collapsed \{\s*display: none;/);
    expect(css).toMatch(
      /@media \(max-width: 640px\) \{\s*\.bu-adminnav\.bu-adminnav--bp-640 > \.bu-adminnav__list \{\s*display: none;\s*\}\s*\.bu-adminnav\.bu-adminnav--bp-640 \.bu-adminnav__collapsed \{\s*display: block;/,
    );
  });

  it("no longer scrolls sideways on narrow screens in the auto layout; that form stays available only as the fixed horizontal layout", () => {
    const media = css.slice(css.indexOf("@media (max-width: 640px)"));
    expect(media).not.toContain("overflow-x");
    expect(css).toMatch(/\.bu-adminnav--horizontal \.bu-adminnav__list \{[^}]*overflow-x: auto;/);
  });
});

describe("AdminNav breakpoint", () => {
  it("collapses at 640px when no breakpoint is given, from the style sheet alone, with no inline style", () => {
    const markup = html(<AdminNav items={items} />);
    expect(markup).toContain('class="bu-adminnav bu-adminnav--auto bu-adminnav--bp-640"');
    expect(markup).not.toContain("<style");
    expect(css.match(/@media/g)).toHaveLength(1);
  });

  it("with 960 collapses the menu by the same rules as at 640, under @media (max-width: 960px), written once however many menus share the width", () => {
    const markup = html(<AdminNav items={items} breakpoint={960} />);
    expect(markup).toContain('class="bu-adminnav bu-adminnav--auto bu-adminnav--bp-960"');
    expect(markup).not.toContain("bu-adminnav--bp-640");
    const [style] = styleTags(markup);
    expect(markup).toMatch(/^<style data-precedence="default" data-href="bu-adminnav-bp-960">/);
    expect(minifyCss(style)).toBe(sameRulesAt(css, 960));
    expect(minifyCss(mediaBlock(css, 640))).toContain(".bu-adminnav.bu-adminnav--bp-640>.bu-adminnav__list{display:none}");
    const twice = html(
      <>
        <AdminNav items={items} breakpoint={960} />
        <AdminNav items={items} breakpoint={960} />
      </>,
    );
    expect(styleTags(twice)).toHaveLength(1);
  });

  it("falls back to 640 for a width outside the offered list", () => {
    const markup = html(<AdminNav items={items} breakpoint={700 as never} />);
    expect(markup).toContain("bu-adminnav--bp-640");
    expect(markup).not.toContain("<style");
  });

  it("ignores the breakpoint in the vertical, horizontal and collapsed layouts, which never switch by width", () => {
    for (const layout of ["vertical", "horizontal", "collapsed"] as const) {
      const markup = html(<AdminNav layout={layout} items={items} breakpoint={960} />);
      expect(markup, layout).not.toContain("bu-adminnav--bp-");
      expect(markup, layout).not.toContain("<style");
    }
  });
});
