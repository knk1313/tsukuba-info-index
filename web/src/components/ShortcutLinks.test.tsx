import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ShortcutLinks } from ".";
import css from "./ShortcutLinks.css?raw";
import source from "./ShortcutLinks.tsx?raw";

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

  it("draws an icon before the text only for a link that has one, and marks the list, so a list without icons stays exactly as above", () => {
    const icon = <svg aria-hidden="true" />;
    expect(renderToStaticMarkup(<ShortcutLinks label="目的から探す" links={[{ ...links[0], icon }, links[1]]} />)).toBe(
      '<nav class="bu-shortcuts" aria-label="目的から探す"><ul class="bu-shortcuts__list has-icons">' +
        '<li><a class="bu-shortcuts__link" href="/events?date=weekend"><svg aria-hidden="true"></svg><span class="bu-shortcuts__label">今週末の<wbr/>イベント</span></a></li>' +
        '<li><a class="bu-shortcuts__link" href="/spots?category=park"><span class="bu-shortcuts__label">公園</span></a></li></ul></nav>',
    );
  });

  it("breaks a label under an icon only between phrases, after の or ・ and before a katakana word, so a narrow tile never reads 児童館・子育て支／援", () => {
    const label = (text: string) =>
      renderToStaticMarkup(<ShortcutLinks label="近道" links={[{ label: text, href: "/", icon: <svg /> }]} />).match(/__label">(.*?)<\/span>/)?.[1].split("<wbr/>");
    expect(label("今週末の子供向けイベント")).toEqual(["今週末の", "子供向け", "イベント"]);
    expect(label("児童館・子育て支援")).toEqual(["児童館・", "子育て支援"]);
    expect(label("季節の催しと花")).toEqual(["季節の", "催しと花"]);
    expect(label("図書館")).toEqual(["図書館"]);
    expect(css).toMatch(/\.has-icons \.bu-shortcuts__label \{[^}]*word-break: keep-all;/);
  });

  it("finds the phrases without a lookbehind, which stops the whole script it is bundled into on Safari before 16.4, on every page of the site", () => {
    expect(source).not.toMatch(/\(\?<[=!]/);
  });

  it("puts the text in the middle of the tile when its link has no icon beside others that do, instead of leaving it at the top over an empty half", () => {
    expect(css).toMatch(/\.has-icons \.bu-shortcuts__label:first-child \{\s*margin-block: auto;/);
  });

  it("sets up to eight icons in at most two rows on a phone, three across for five, six or nine and four across for the rest from four up, so the first event stays close to the top and no icon is left alone on a row", () => {
    const four = (count: number) => {
      const many = Array.from({ length: count }, (_, i) => ({ label: `${i}`, href: `/${i}`, icon: <svg /> }));
      return renderToStaticMarkup(<ShortcutLinks label="近道" links={many} />).includes('class="bu-shortcuts__list has-icons is-four"');
    };
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(four)).toEqual([false, false, false, true, false, false, true, true, false, true]);
    expect(css).toMatch(/\.has-icons \{[^}]*repeat\(3, minmax\(0, 1fr\)\)/);
    expect(css).toMatch(/\.has-icons\.is-four \{[^}]*repeat\(4, minmax\(0, 1fr\)\)/);
  });

  it("changes the look only under a list with icons, since the season pages, the lists of kinds and the not-found page show the same links as plain pills", () => {
    const [plain, withIcons] = [css.slice(0, css.indexOf(".has-icons")), css.slice(css.indexOf(".has-icons"))];
    expect(plain).not.toContain("svg");
    expect(plain).not.toContain("@media");
    for (const selector of withIcons.match(/^ *[.\w][^{}@]*(?=\{)/gm) ?? []) expect(selector).toContain(".has-icons");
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
