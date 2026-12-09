import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ArticleActions,
  ArticleHeader,
  AuthorProfileCard,
  Breadcrumb,
  CodeBlock,
  LinkCard,
  Prose,
  TableOfContents,
  linkDomain,
  numberHeadings,
} from ".";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

describe("ArticleHeader", () => {
  const header = <ArticleHeader title="記事の題" author={{ name: "山田 ことり" }} publishedAt="2026-11-28T09:00:00+09:00" />;

  it("renders the title as the page's only h1, with the byline and date", () => {
    const markup = html(header);
    expect(markup.match(/<h1/g)).toHaveLength(1);
    expect(markup).toContain('dateTime="2026-11-28T09:00:00+09:00"');
  });

  it("shows the cover as a decorative image unless alt text is given", () => {
    expect(html(<ArticleHeader {...header.props} cover="/c.svg" />)).toContain('<img src="/c.svg" alt=""');
    expect(html(<ArticleHeader {...header.props} cover="/c.svg" coverAlt="山の写真" />)).toContain('alt="山の写真"');
  });

  it("renders the lead only when given", () => {
    expect(html(header)).not.toContain("bu-article-header__lead");
    expect(html(<ArticleHeader {...header.props} lead="要約" />)).toContain('<p class="bu-article-header__lead">要約</p>');
  });
});

describe("TableOfContents", () => {
  const items = Array.from({ length: 12 }, (_, i) => ({
    id: `s${i}`,
    label: `節${i}`,
    level: (i % 3 === 0 ? 2 : 3) as 2 | 3,
  }));

  it("numbers h2 headings 1, 2, 3 and h3 headings under them 1-1, 1-2", () => {
    expect(
      numberHeadings([
        { id: "a", label: "A", level: 2 },
        { id: "b", label: "B", level: 3 },
        { id: "c", label: "C", level: 3 },
        { id: "d", label: "D", level: 2 },
        { id: "e", label: "E", level: 3 },
      ]).map((h) => h.number),
    ).toEqual(["1.", "1-1.", "1-2.", "2.", "2-1."]);
  });

  it("numbers an h3 that comes before any h2 under section 0", () => {
    expect(numberHeadings([{ id: "a", label: "A", level: 3 }])[0].number).toBe("0-1.");
  });

  it("links every entry to its heading id", () => {
    expect(html(<TableOfContents items={items.slice(0, 2)} />)).toContain('href="#s0"');
  });

  it("shows only the first entries and a collapsed toggle when there are more than collapseAfter", () => {
    const markup = html(<TableOfContents items={items} collapseAfter={8} />);
    expect(markup.match(/<li/g)).toHaveLength(8);
    expect(markup).toMatch(/<button[^>]*aria-expanded="false"[^>]*>すべて表示（12件）<\/button>/);
  });

  it("shows every entry and no toggle when the list is short enough", () => {
    const markup = html(<TableOfContents items={items} collapseAfter={20} />);
    expect(markup.match(/<li/g)).toHaveLength(12);
    expect(markup).not.toContain("aria-expanded");
  });

  it("is a navigation landmark named by its title", () => {
    expect(html(<TableOfContents items={items.slice(0, 1)} />)).toMatch(/<nav [^>]*aria-labelledby="([^"]+)".*<h2 id="\1"[^>]*>目次<\/h2>/);
  });

  it("hides the numbers when numbered is false", () => {
    expect(html(<TableOfContents items={items.slice(0, 1)} numbered={false} />)).not.toContain("bu-toc__number");
  });
});

describe("Prose", () => {
  it("styles plain HTML children through one wrapper class", () => {
    expect(html(<Prose><p>本文</p></Prose>)).toBe('<div class="bu-prose bu-prose--md"><p>本文</p></div>');
  });

  it("offers a larger reading size", () => {
    expect(html(<Prose size="lg"><p>本文</p></Prose>)).toContain("bu-prose--lg");
  });
});

describe("CodeBlock", () => {
  it("labels the block with the filename, or the language when there is no filename", () => {
    expect(html(<CodeBlock code="x" language="ts" filename="a.ts" />)).toContain('<span class="bu-code__label">a.ts</span>');
    expect(html(<CodeBlock code="x" language="ts" />)).toContain('<span class="bu-code__label">ts</span>');
  });

  it("makes the scrollable code area reachable by keyboard and names it", () => {
    expect(html(<CodeBlock code="x" language="ts" />)).toMatch(/<pre class="bu-code__pre" tabindex="0" aria-label="ts のコード">/);
  });

  it("offers a copy button that starts in the not-yet-copied state", () => {
    expect(html(<CodeBlock code="x" />)).toMatch(/<button type="button" class="bu-code__copy"[^>]*>コピー<\/button>/);
  });

  it("adds line numbers that screen readers and copy skip", () => {
    const markup = html(<CodeBlock code={"a\nb"} showLineNumbers />);
    expect(markup).toMatch(/<span class="bu-code__ln" aria-hidden="true">1<\/span>/);
    expect(markup).toMatch(/aria-hidden="true">2<\/span>/);
  });

  it("drops one trailing newline so the block has no empty last line", () => {
    expect(html(<CodeBlock code={"a\n"} showLineNumbers />)).not.toContain(">2</span>");
  });
});

describe("LinkCard", () => {
  it("shows the domain without www", () => {
    expect(linkDomain("https://www.example.com/path")).toBe("example.com");
    expect(linkDomain("not a url")).toBe("not a url");
  });

  it("opens the external page in a new tab without giving it access to this page", () => {
    expect(html(<LinkCard href="https://example.com/" title="t" />)).toContain('target="_blank" rel="noopener noreferrer"');
  });

  it("shows a thumbnail only when given", () => {
    expect(html(<LinkCard href="https://example.com/" title="t" />)).not.toContain("<img");
    expect(html(<LinkCard href="https://example.com/" title="t" thumbnail="/t.svg" />)).toContain('<img src="/t.svg" alt=""');
  });
});

describe("ArticleActions", () => {
  it("shows like, share, bookmark and an optional menu", () => {
    const markup = html(<ArticleActions likes={5} menuItems={[{ id: "a", label: "A" }]} />);
    expect(markup).toContain("bu-like");
    expect(markup).toContain('aria-label="シェア"');
    expect(markup).toMatch(/aria-label="保存"[^>]*aria-pressed="false"|aria-pressed="false"[^>]*aria-label="保存"/);
    expect(markup).toContain('aria-haspopup="menu"');
  });

  it("leaves the menu out when there are no menu items", () => {
    expect(html(<ArticleActions likes={5} />)).not.toContain("aria-haspopup");
  });

  it("marks a saved article as pressed", () => {
    expect(html(<ArticleActions likes={5} defaultBookmarked />)).toMatch(/aria-pressed="true"[^>]*aria-label="保存"|aria-label="保存"[^>]*aria-pressed="true"/);
  });
});

describe("AuthorProfileCard", () => {
  const author = { name: "山田 ことり", href: "/u/kotori" };

  it("offers a follow toggle that says what pressing it does", () => {
    expect(html(<AuthorProfileCard author={author} />)).toMatch(/aria-pressed="false"[^>]*>.*フォロー</);
    expect(html(<AuthorProfileCard author={author} defaultFollowing />)).toMatch(/aria-pressed="true"[^>]*>.*フォロー中</);
  });

  it("renders the bio and profile links when given", () => {
    const markup = html(<AuthorProfileCard author={author} bio="自己紹介" links={[{ label: "RSS", href: "/rss" }]} />);
    expect(markup).toContain('<p class="bu-profile__bio">自己紹介</p>');
    expect(markup).toContain('href="/rss"');
  });

  it("formats the follower count the Japanese way", () => {
    expect(html(<AuthorProfileCard author={author} followers={12480} />)).toContain("12,480");
  });
});

describe("Breadcrumb", () => {
  const items = [{ label: "ホーム", href: "/" }, { label: "技術", href: "/tech" }, { label: "記事" }];

  it("is a navigation landmark named パンくずリスト", () => {
    expect(html(<Breadcrumb items={items} />)).toMatch(/^<nav aria-label="パンくずリスト"/);
  });

  it("marks the last item as the current page and does not link it", () => {
    expect(html(<Breadcrumb items={items} />)).toContain('<span aria-current="page">記事</span>');
  });

  it("hides separators from screen readers", () => {
    expect(html(<Breadcrumb items={items} />).match(/aria-hidden="true">\/<\/span>/g)).toHaveLength(2);
  });
});
