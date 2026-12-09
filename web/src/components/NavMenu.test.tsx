import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NAV_MENU_LAYOUTS, NavMenu, type NavMenuItem } from ".";
import css from "./NavMenu.css?raw";
import disclosureCss from "./NavDisclosure.css?raw";
import { closesOn } from "./NavDisclosure";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

const items: NavMenuItem[] = [
  { label: "イベント", href: "/events" },
  { label: "管理画面", href: "/settings" },
  { label: "このサイトについて", href: "/about" },
];

const count = (markup: string, fragment: string) => markup.split(fragment).length - 1;

describe("NavMenu", () => {
  it("offers an automatic layout plus always-inline and always-collapsed ones", () => {
    expect(NAV_MENU_LAYOUTS).toEqual(["auto", "inline", "collapsed"]);
  });

  it("is a navigation landmark named メニュー by default, or by the label prop", () => {
    expect(html(<NavMenu items={items} />)).toMatch(/^<nav class="bu-navmenu bu-navmenu--auto bu-navmenu--bp-640" aria-label="メニュー">/);
    expect(html(<NavMenu items={items} label="サイト" />)).toContain('aria-label="サイト"');
  });

  it("in the inline layout renders only a row of plain links, with no button", () => {
    const markup = html(<NavMenu layout="inline" items={items} />);
    expect(count(markup, "<a ")).toBe(3);
    expect(markup).not.toContain("<details");
    expect(markup).not.toContain("<summary");
  });

  it("in the collapsed layout renders only a details disclosure, so it opens and closes without JavaScript", () => {
    const markup = html(<NavMenu layout="collapsed" items={items} />);
    expect(markup).not.toContain("bu-navmenu__inline");
    expect(markup).toMatch(/<details class="bu-navdisclosure[^"]*"><summary class="bu-navdisclosure__toggle" aria-label="メニューを開く">/);
    expect(count(markup, "<a ")).toBe(3);
    expect(markup).toMatch(/<\/summary><div class="bu-navdisclosure__panel"><ul class="bu-navmenu__list">/);
  });

  it("is closed in the server output, since a details element starts closed without the open attribute", () => {
    expect(html(<NavMenu layout="collapsed" items={items} />)).not.toMatch(/<details[^>]* open/);
  });

  it("leaves aria-expanded off the server output, because a static value would contradict the browser's own open state once the reader opens it without JavaScript; the client sets it after hydration", () => {
    expect(html(<NavMenu layout="collapsed" items={items} />)).not.toContain("aria-expanded");
  });

  it("in the auto layout renders both forms, and the style sheet shows exactly one of them at any width", () => {
    const markup = html(<NavMenu items={items} />);
    expect(markup).toContain('<ul class="bu-navmenu__inline">');
    expect(markup).toContain("<details");
    expect(css).toMatch(/\.bu-navmenu--auto \.bu-navmenu__collapsed \{\s*display: none;/);
    expect(css).toMatch(
      /@media \(max-width: 640px\) \{\s*\.bu-navmenu--bp-640 \.bu-navmenu__inline \{\s*display: none;\s*\}\s*\.bu-navmenu--bp-640 \.bu-navmenu__collapsed \{\s*display: block;/,
    );
  });

  it("marks only the item whose href equals current with aria-current=page, in both forms", () => {
    const markup = html(<NavMenu items={items} current="/settings" />);
    expect(count(markup, 'aria-current="page"')).toBe(2);
    expect(count(markup, 'href="/settings" aria-current="page"')).toBe(2);
    expect(html(<NavMenu items={items} current="/settings/review" />)).not.toContain("aria-current");
    expect(html(<NavMenu items={items} />)).not.toContain("aria-current");
  });

  it("switches at 640px by default, and at another width through an inline style rule hoisted once per breakpoint", () => {
    expect(html(<NavMenu items={items} />)).not.toContain("<style");
    const markup = html(<NavMenu items={items} breakpoint={480} />);
    expect(markup).toContain('class="bu-navmenu bu-navmenu--auto bu-navmenu--bp-480"');
    expect(markup).toMatch(/^<style data-precedence="default" data-href="bu-navmenu-bp-480">@media \(max-width: 480px\)/);
    expect(markup).toContain(".bu-navmenu--bp-480 .bu-navmenu__inline{display:none}");
    expect(markup).toContain(".bu-navmenu--bp-480 .bu-navmenu__collapsed{display:block}");
    const twice = html(
      <>
        <NavMenu items={items} breakpoint={480} />
        <NavMenu items={items} breakpoint={480} />
      </>,
    );
    expect(count(twice, "<style")).toBe(1);
  });

  it("rounds the breakpoint to whole pixels and falls back to 640 for zero, negative or non-finite values", () => {
    expect(html(<NavMenu items={items} breakpoint={480.4} />)).toContain("bu-navmenu--bp-480");
    for (const bad of [0, -10, Number.NaN, Number.POSITIVE_INFINITY]) {
      const markup = html(<NavMenu items={items} breakpoint={bad} />);
      expect(markup, String(bad)).toContain("bu-navmenu--bp-640");
      expect(markup, String(bad)).not.toContain("<style");
    }
  });

  it("ignores the breakpoint outside the auto layout", () => {
    for (const layout of ["inline", "collapsed"] as const) {
      const markup = html(<NavMenu layout={layout} items={items} breakpoint={480} />);
      expect(markup).not.toContain("bu-navmenu--bp-");
      expect(markup).not.toContain("<style");
    }
  });

  it("keeps the inline links on one line, styled like the site header links", () => {
    expect(css).toMatch(/\.bu-navmenu__inline \{[^}]*flex-wrap: nowrap;/);
    expect(css).toMatch(/\.bu-navmenu__link \{[^}]*white-space: nowrap;/);
  });

  it("renders nothing but the landmark when there are no items", () => {
    expect(html(<NavMenu layout="inline" items={[]} />)).toBe(
      '<nav class="bu-navmenu bu-navmenu--inline" aria-label="メニュー"><ul class="bu-navmenu__inline"></ul></nav>',
    );
  });
});

describe("NavDisclosure", () => {
  it("hides the browser's own disclosure triangle so only the menu icon shows", () => {
    expect(disclosureCss).toMatch(/\.bu-navdisclosure__toggle \{[^}]*list-style: none;/);
    expect(disclosureCss).toMatch(/\.bu-navdisclosure__toggle::-webkit-details-marker \{\s*display: none;/);
  });

  it("lays the open panel over the content below instead of pushing it down", () => {
    expect(disclosureCss).toMatch(/\.bu-navdisclosure \{[^}]*position: relative;/);
    expect(disclosureCss).toMatch(/\.bu-navdisclosure__panel \{[^}]*position: absolute;[^}]*top: calc\(100% \+ 8px\);/);
  });

  it("hangs the panel from the button's right edge by default, and from its left edge when aligned to the start, so it stays on screen wherever the button sits", () => {
    expect(disclosureCss).toMatch(/\.bu-navdisclosure__panel \{[^}]*right: 0;/);
    expect(disclosureCss).toMatch(/\.bu-navdisclosure--start \.bu-navdisclosure__panel \{\s*right: auto;\s*left: 0;/);
    expect(html(<NavMenu layout="collapsed" items={items} />)).toContain('<details class="bu-navdisclosure bu-navmenu__collapsed">');
  });

  it("swaps the menu icon for a close icon while open", () => {
    expect(disclosureCss).toMatch(/\.bu-navdisclosure\[open\] \.bu-navdisclosure__open-icon,\s*\.bu-navdisclosure:not\(\[open\]\) \.bu-navdisclosure__close-icon \{\s*display: none;/);
  });

  it("closes on the Escape key and on no other key", () => {
    expect(closesOn({ kind: "key", key: "Escape" })).toBe(true);
    for (const key of ["Enter", " ", "Tab", "ArrowDown", "Esc"]) expect(closesOn({ kind: "key", key }), key).toBe(false);
  });

  it("closes on a press outside the disclosure, but not on one inside it, so the summary's own toggle is not undone", () => {
    expect(closesOn({ kind: "pointer", inside: false })).toBe(true);
    expect(closesOn({ kind: "pointer", inside: true })).toBe(false);
  });

  it("closes when a link in the panel is chosen, but not on a click elsewhere in the panel", () => {
    expect(closesOn({ kind: "click", onLink: true })).toBe(true);
    expect(closesOn({ kind: "click", onLink: false })).toBe(false);
  });
});
