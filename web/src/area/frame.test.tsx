import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NotFoundContent } from "./NotFoundContent";
import { ShortcutIcon } from "./ShortcutIcon";
import { SiteFooter } from "./SiteFooter";
import { currentItem, SiteHeader } from "./SiteHeader";
import { searchHref, SiteSearchField } from "./SiteSearchField";

const items = [
  { label: "イベント", href: "/events" },
  { label: "季節", href: "/seasons" },
];

describe("the frame of a site", () => {
  it("opens the header with the name of the site as the way home", () => {
    expect(renderToStaticMarkup(<SiteHeader name="地域の名前">{null}</SiteHeader>)).toBe('<header class="app__header"><a class="app__logo" href="/">地域の名前</a></header>');
  });

  it("marks a place as current on its own page and on every page below it, and none elsewhere", () => {
    expect(currentItem(items, "/seasons")).toBe("/seasons");
    expect(currentItem(items, "/events/abc")).toBe("/events");
    expect(currentItem(items, "/eventsx")).toBeUndefined();
  });

  it("searches for the words given, and lists all events when there are none", () => {
    expect(searchHref("図書 館")).toBe("/search?q=%E5%9B%B3%E6%9B%B8%20%E9%A4%A8");
    expect(searchHref("")).toBe("/events");
  });

  it("keeps the words already searched in the field", () => {
    expect(renderToStaticMarkup(<SiteSearchField defaultValue="祭り" onNavigate={() => {}} />)).toContain('value="祭り"');
  });

  it("says where the listings come from before the links it is given", () => {
    const markup = renderToStaticMarkup(
      <SiteFooter>
        <a href="/about">案内</a>
      </SiteFooter>,
    );
    expect(markup.indexOf("自治体のオープンデータ")).toBeLessThan(markup.indexOf('<p><a href="/about">案内</a></p></footer>'));
  });

  it("says first that the event may be over, then offers the shortcuts before the plain links", () => {
    const markup = renderToStaticMarkup(<NotFoundContent shortcuts={[{ label: "今週末", href: "/weekend" }]} links={[{ label: "施設", href: "/facilities" }]} />);
    expect(markup).toContain("終了したイベントか、URLの間違いかもしれません。");
    expect(markup.indexOf('href="/weekend"')).toBeLessThan(markup.indexOf('href="/facilities"'));
  });

  it("draws a shortcut picture by its name at 24px", () => {
    expect(renderToStaticMarkup(<ShortcutIcon name="tree" />)).toMatch(/^<svg[^>]*width="24"/);
  });
});
