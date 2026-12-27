import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ShortcutLinks } from ".";
import css from "./ShortcutLinks.css?raw";

const links = [
  { label: "今週末のイベント", href: "/events?date=weekend" },
  { label: "公園", href: "/spots?category=park" },
];

describe("ShortcutLinks", () => {
  it("lists plain anchors in the given order inside a named nav, so crawlers follow them and screen readers can jump to them", () => {
    expect(renderToStaticMarkup(<ShortcutLinks label="目的から探す" links={links} />)).toBe(
      '<nav class="bu-shortcuts" aria-label="目的から探す"><ul class="bu-shortcuts__list">' +
        '<li><a class="bu-shortcuts__link" href="/events?date=weekend">今週末のイベント</a></li>' +
        '<li><a class="bu-shortcuts__link" href="/spots?category=park">公園</a></li></ul></nav>',
    );
  });

  it("is left out entirely when there is nothing to link to, instead of leaving an empty nav", () => {
    expect(renderToStaticMarkup(<ShortcutLinks label="目的から探す" links={[]} />)).toBe("");
  });

  it("wraps onto more lines instead of scrolling sideways, so no shortcut is hidden on a phone, and keeps each one 44px tall for a thumb", () => {
    expect(css).toContain("flex-wrap: wrap");
    expect(css).toContain("min-height: 44px");
    expect(css).not.toContain("overflow");
  });
});
