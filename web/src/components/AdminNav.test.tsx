import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ADMIN_NAV_LAYOUTS, AdminNav, type AdminNavItem } from ".";
import css from "./AdminNav.css?raw";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

const items: AdminNavItem[] = [
  { id: "review", label: "確認待ち", href: "/settings/review", count: 42 },
  { id: "events", label: "イベント", href: "/settings/events", count: 0 },
  { id: "places", label: "施設", href: "/settings/places" },
];

describe("AdminNav", () => {
  it("is a navigation landmark with a plain link for every item", () => {
    const markup = html(<AdminNav items={items} current="events" />);
    expect(markup).toMatch(/^<nav class="bu-adminnav bu-adminnav--auto" aria-label="管理メニュー">/);
    expect(markup.match(/<a /g)).toHaveLength(3);
  });

  it("marks only the current page with aria-current=page", () => {
    const markup = html(<AdminNav items={items} current="events" />);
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

  it("offers an automatic layout plus fixed vertical and horizontal ones", () => {
    expect(ADMIN_NAV_LAYOUTS).toEqual(["auto", "vertical", "horizontal"]);
  });

  it("lays out vertically by default and scrolls sideways on screens 640px wide or less in the auto layout", () => {
    expect(css).toMatch(/@media \(max-width: 640px\) \{\s*\.bu-adminnav--auto \.bu-adminnav__list \{[^}]*flex-direction: row;[^}]*overflow-x: auto;/);
    expect(css).toMatch(/\.bu-adminnav--horizontal \.bu-adminnav__list \{[^}]*overflow-x: auto;/);
  });
});
