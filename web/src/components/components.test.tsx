import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ArticleCard,
  AuthorByline,
  Avatar,
  Button,
  Dialog,
  IconButton,
  LikeButton,
  Menu,
  MenuIcon,
  PenIcon,
  SearchField,
  SearchIcon,
  Tabs,
  Tag,
  type Article,
} from ".";
import { cx } from "./cx";
import { formatDate } from "./format";
import { menuDismissal } from "./Menu";
import { tabAfterKey } from "./Tabs";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const doc = (node: React.ReactElement) => {
  const markup = html(node);
  return {
    markup,
    has: (fragment: string) => markup.includes(fragment),
  };
};

const article: Article = {
  id: "a",
  title: "タイトル",
  excerpt: "抜粋",
  href: "/n/a",
  thumbnail: "/samples/cover-1.svg",
  author: { name: "山田 ことり" },
  publishedAt: "2026-11-28T09:00:00+09:00",
  likes: 3,
};

describe("Button", () => {
  it("renders a primary, medium, non-submitting button by default", () => {
    const b = doc(<Button>続ける</Button>);
    expect(b.has('type="button"')).toBe(true);
    expect(b.has("bu-btn--primary")).toBe(true);
    expect(b.has("bu-btn--md")).toBe(true);
  });

  it("disables the button and sets aria-busy while loading", () => {
    const b = doc(<Button loading>続ける</Button>);
    expect(b.has("disabled")).toBe(true);
    expect(b.has('aria-busy="true"')).toBe(true);
  });

  it("does not set aria-busy when not loading", () => {
    expect(doc(<Button>続ける</Button>).has("aria-busy")).toBe(false);
  });

  it("replaces iconStart with a spinner and hides iconEnd while loading", () => {
    const b = doc(
      <Button loading iconStart={<PenIcon className="start" />} iconEnd={<PenIcon className="end" />}>
        続ける
      </Button>,
    );
    expect(b.has("bu-btn__spinner")).toBe(true);
    expect(b.has('class="start"')).toBe(false);
    expect(b.has('class="end"')).toBe(false);
  });
});

describe("IconButton", () => {
  it("uses the label as both the accessible name and the tooltip", () => {
    const b = doc(<IconButton label="シェア" icon={<PenIcon />} />);
    expect(b.has('aria-label="シェア"')).toBe(true);
    expect(b.has('title="シェア"')).toBe(true);
  });

  it("hides its icons from assistive technology", () => {
    expect(doc(<IconButton label="シェア" icon={<PenIcon />} />).has('aria-hidden="true"')).toBe(true);
  });
});

describe("Tag", () => {
  it("shows the label after a hash that screen readers skip", () => {
    expect(doc(<Tag label="デザイン" />).has('<span class="bu-tag__hash" aria-hidden="true">#</span>デザイン')).toBe(true);
  });

  it("renders a link to the tag page when href is given", () => {
    expect(doc(<Tag label="デザイン" href="/tags/design" />).markup).toMatch(/^<a [^>]*href="\/tags\/design"/);
  });

  it("renders a toggle button with aria-pressed when only onClick is given", () => {
    const t = doc(<Tag label="デザイン" onClick={() => {}} selected />);
    expect(t.markup).toMatch(/^<button type="button"/);
    expect(t.has('aria-pressed="true"')).toBe(true);
  });

  it("prefers the link when both href and onClick are given", () => {
    expect(doc(<Tag label="デザイン" href="/t" onClick={() => {}} />).markup).toMatch(/^<a /);
  });

  it("renders plain text when neither href nor onClick is given", () => {
    expect(doc(<Tag label="デザイン" />).markup).toMatch(/^<span /);
  });
});

describe("Avatar", () => {
  it("shows the image with the name as alt text", () => {
    expect(doc(<Avatar name="山田 ことり" src="/a.svg" />).has('<img src="/a.svg" alt="山田 ことり"/>')).toBe(true);
  });

  it("shows the first character of the name, labelled with the full name, when there is no image", () => {
    expect(doc(<Avatar name="山田 ことり" />).has('role="img" aria-label="山田 ことり" class="bu-avatar__initial">山<')).toBe(true);
  });

  it("keeps a character outside the basic plane whole", () => {
    expect(doc(<Avatar name="𠮷田" />).has(">𠮷<")).toBe(true);
  });

  it("ignores leading spaces and falls back to a question mark for an empty name", () => {
    expect(doc(<Avatar name="  佐藤" />).has(">佐<")).toBe(true);
    expect(doc(<Avatar name="" />).has(">?<")).toBe(true);
  });
});

describe("LikeButton", () => {
  it("adds the viewer's own like to the count from other readers", () => {
    const b = doc(<LikeButton count={128} defaultLiked />);
    expect(b.has('aria-pressed="true"')).toBe(true);
    expect(b.has('aria-label="いいね 129件"')).toBe(true);
  });

  it("lets the liked prop override defaultLiked", () => {
    expect(doc(<LikeButton count={128} liked={false} defaultLiked />).has('aria-label="いいね 128件"')).toBe(true);
  });

  it("groups digits the Japanese way", () => {
    expect(doc(<LikeButton count={12480} />).has(">12,480<")).toBe(true);
  });
});

describe("AuthorByline", () => {
  it("links the name only when the author has an href", () => {
    expect(doc(<AuthorByline author={{ name: "a", href: "/u/a" }} />).has('<a class="bu-byline__name" href="/u/a">')).toBe(true);
    expect(doc(<AuthorByline author={{ name: "a" }} />).has("<a ")).toBe(false);
  });

  it("renders the publication date as a time element that keeps the ISO value", () => {
    const b = doc(<AuthorByline author={{ name: "a" }} date="2026-11-28T09:00:00+09:00" />);
    expect(b.has('<time class="bu-byline__date" dateTime="2026-11-28T09:00:00+09:00">2026/11/28</time>')).toBe(true);
  });

  it("uses an extra-small avatar in the small size and a medium one otherwise", () => {
    expect(doc(<AuthorByline author={{ name: "a" }} size="sm" />).has("bu-avatar--xs")).toBe(true);
    expect(doc(<AuthorByline author={{ name: "a" }} />).has("bu-avatar--md")).toBe(true);
  });

  it("renders a trailing action such as a follow button", () => {
    expect(doc(<AuthorByline author={{ name: "a" }} action={<button>フォロー</button>} />).has("bu-byline__action")).toBe(true);
  });
});

describe("ArticleCard", () => {
  it("hides the thumbnail and the excerpt in the compact layout", () => {
    const c = doc(<ArticleCard article={article} layout="compact" />);
    expect(c.has("bu-card__thumb")).toBe(false);
    expect(c.has("bu-card__excerpt")).toBe(false);
  });

  it("keeps the thumbnail link out of the tab order and the accessibility tree, since the title links to the same page", () => {
    expect(doc(<ArticleCard article={article} />).has('class="bu-card__thumb" href="/n/a" tabindex="-1" aria-hidden="true"')).toBe(true);
  });

  it("shows a paid badge with the price in yen only for paid articles", () => {
    expect(doc(<ArticleCard article={{ ...article, price: 300 }} />).markup).toMatch(/bu-card__badge"[^>]*>有料 ￥300</);
    expect(doc(<ArticleCard article={article} />).has("bu-card__badge")).toBe(false);
  });

  it("renders the title at the requested heading level, h3 by default", () => {
    expect(doc(<ArticleCard article={article} />).has('<h3 class="bu-card__title">')).toBe(true);
    expect(doc(<ArticleCard article={article} headingLevel={2} />).has('<h2 class="bu-card__title">')).toBe(true);
  });

  it("renders extra actions such as a Menu in the footer", () => {
    expect(doc(<ArticleCard article={article} actions={<button className="extra" />} />).has('class="extra"')).toBe(true);
  });
});

describe("ArticleCard keeps the same shape whatever the content", () => {
  it("reserves the excerpt area even when there is no excerpt", () => {
    for (const layout of ["vertical", "horizontal"] as const) {
      expect(html(<ArticleCard article={{ ...article, excerpt: undefined }} layout={layout} />), layout).toContain(
        '<p class="bu-card__excerpt"></p>',
      );
    }
  });

  it("does not reserve an excerpt area in the compact layout", () => {
    expect(html(<ArticleCard article={article} layout="compact" />)).not.toContain("bu-card__excerpt");
  });

  it("shows the paid badge over the thumbnail, so the title does not move down", () => {
    const markup = html(<ArticleCard article={{ ...article, price: 300 }} />);
    expect(markup).toMatch(/class="bu-card__thumb"[^>]*>(?:(?!<\/a>).)*bu-card__badge/);
    expect(markup).not.toMatch(/<h3[^>]*>.*bu-card__badge/);
  });

  it("shows the paid badge inside the title line when there is no thumbnail to sit on", () => {
    for (const a of [{ ...article, price: 300, thumbnail: undefined }, { ...article, price: 300 }]) {
      const layout = a.thumbnail ? "compact" : "vertical";
      expect(html(<ArticleCard article={a} layout={layout} />), layout).toMatch(/<h3 class="bu-card__title"><span class="bu-card__badge">/);
    }
  });

  it("announces the price with the title when the badge sits on the hidden thumbnail", () => {
    const markup = html(<ArticleCard article={{ ...article, price: 300 }} />);
    expect(markup).toMatch(/<span class="bu-card__badge" aria-hidden="true">有料 ￥300<\/span>/);
    expect(markup).toMatch(/<h3 class="bu-card__title"><a [^>]*>タイトル<\/a><span class="bu-card__sr">（有料 ￥300）<\/span><\/h3>/);
  });
});

describe("Tabs", () => {
  const items = [
    { id: "a", label: "A" },
    { id: "b", label: "B", count: 2 },
  ];

  it("renders only the tab list when no item has content", () => {
    const t = doc(<Tabs label="フィード" items={items} />);
    expect(t.has('role="tablist" aria-label="フィード"')).toBe(true);
    expect(t.has('role="tabpanel"')).toBe(false);
    expect(t.has("aria-controls")).toBe(false);
  });

  it("selects the first tab by default and makes only the selected tab tabbable", () => {
    const t = doc(<Tabs label="フィード" items={items} />).markup;
    expect(t).toMatch(/aria-selected="true" tabindex="0"[^>]*>A</);
    expect(t).toMatch(/aria-selected="false" tabindex="-1"[^>]*>B/);
  });

  it("links the panel to the selected tab when items have content", () => {
    const t = doc(<Tabs label="x" items={[{ id: "a", label: "A", content: "本文" }]} />).markup;
    const tabId = t.match(/role="tab" id="([^"]+)"/)![1];
    expect(t).toContain(`aria-labelledby="${tabId}"`);
    expect(t).toMatch(/role="tabpanel"[^>]*>本文</);
  });

  it("moves with the arrow keys around the ends, and to the first and last tab with Home and End", () => {
    const press = (key: string, index: number) => tabAfterKey({ key, altKey: false, ctrlKey: false, metaKey: false }, index, 3);
    expect(press("ArrowRight", 0)).toBe(1);
    expect(press("ArrowRight", 2)).toBe(0);
    expect(press("ArrowLeft", 0)).toBe(2);
    expect(press("Home", 2)).toBe(0);
    expect(press("End", 0)).toBe(2);
    for (const key of ["Tab", "Enter", "ArrowDown", "a"]) expect(press(key, 1), key).toBeNull();
  });

  it("leaves arrow keys with Alt, Ctrl or Command to the browser, because Alt+Left (Command+Left on a Mac) goes back a page", () => {
    for (const modifier of ["altKey", "ctrlKey", "metaKey"] as const) {
      const press = { key: "ArrowLeft", altKey: false, ctrlKey: false, metaKey: false, [modifier]: true };
      expect(tabAfterKey(press, 1, 3), modifier).toBeNull();
    }
  });

  it("shows counts next to labels", () => {
    expect(doc(<Tabs label="x" items={items} />).has('<span class="bu-tabs__count">2</span>')).toBe(true);
  });
});

describe("SearchField", () => {
  it("wraps the input in a search landmark and names the input with the label", () => {
    const s = doc(<SearchField label="記事を検索" />);
    expect(s.has('<form role="search"')).toBe(true);
    expect(s.has('aria-label="記事を検索"')).toBe(true);
  });

  it("shows the clear button only when there is a value and the field is enabled", () => {
    expect(doc(<SearchField label="x" />).has("bu-search__clear")).toBe(false);
    expect(doc(<SearchField label="x" defaultValue="a" />).has("bu-search__clear")).toBe(true);
    expect(doc(<SearchField label="x" defaultValue="a" disabled />).has("bu-search__clear")).toBe(false);
  });
});

describe("Menu", () => {
  it("renders a closed trigger that announces a menu popup, without the menu itself", () => {
    const m = doc(<Menu label="記事のメニュー" items={[{ id: "a", label: "A" }]} />);
    expect(m.has('aria-label="記事のメニュー"')).toBe(true);
    expect(m.has('aria-haspopup="menu"')).toBe(true);
    expect(m.has('aria-expanded="false"')).toBe(true);
    expect(m.has('role="menu"')).toBe(false);
  });

  it("keeps Escape to itself, and lets Tab and Shift+Tab through after putting focus back on the trigger, so the browser moves on from there", () => {
    expect(menuDismissal("Escape")).toBe("cancel");
    expect(menuDismissal("Tab")).toBe("leave");
    for (const key of ["ArrowDown", "Home", "Enter", "a"]) expect(menuDismissal(key), key).toBeNull();
  });
});

describe("Dialog", () => {
  it("renders nothing while closed", () => {
    expect(html(<Dialog open={false} onClose={() => {}} title="t" />)).toBe("");
  });
});

describe("helpers", () => {
  it("formats dates in Japan time, so a late UTC evening is the next day", () => {
    expect(formatDate("2026-12-08T20:00:00Z")).toBe("2026/12/9");
  });

  it("returns the input unchanged when it is not a date", () => {
    expect(formatDate("いつか")).toBe("いつか");
  });

  it("joins class names and skips empty values", () => {
    expect(cx("a", false, null, undefined, "", "b")).toBe("a b");
  });
});

describe("MenuIcon", () => {
  it("draws three horizontal lines with the same size and stroke as the other icons", () => {
    const menu = html(<MenuIcon />);
    const search = html(<SearchIcon />);
    const frame = (svg: string) => svg.slice(0, svg.indexOf(">"));
    expect(frame(menu)).toBe(frame(search));
    expect(menu).toContain('stroke-width="1.8"');
    expect(menu.match(/M\d+ \d+h\d+/g)).toHaveLength(3);
  });
});
