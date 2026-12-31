import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CardGrid } from "./CardGrid";
import { EmptyState } from "./EmptyState";
import { GuideItem, OfficialLink } from "./GuideItem";
import { LinkGroups } from "./LinkGroups";
import { LinkList } from "./LinkList";
import { Notice } from "./Notice";
import { DetailSection, PageSection } from "./Sections";

describe("the repeated shapes of a page", () => {
  it("heads a section of a page with its links beside the heading", () => {
    expect(
      renderToStaticMarkup(
        <PageSection heading="施設" links={[{ label: "すべて見る", href: "/all" }]}>
          <p />
        </PageSection>,
      ),
    ).toBe('<section class="app__section"><div class="app__section-head"><h2>施設</h2><a href="/all">すべて見る</a></div><p></p></section>');
  });

  it("heads a part of a detail page with a bare heading, a heading with links, or a heading with a mark", () => {
    expect(renderToStaticMarkup(<DetailSection id="a" heading="情報">{null}</DetailSection>)).toBe('<section id="a" class="app__detail"><h2>情報</h2></section>');
    expect(renderToStaticMarkup(<DetailSection heading="近く" links={[]}>{null}</DetailSection>)).toBe('<section class="app__detail"><div class="app__section-head"><h2>近く</h2></div></section>');
    expect(renderToStaticMarkup(<DetailSection heading="花" mark={<svg />}>{null}</DetailSection>)).toBe('<section class="app__detail"><div class="app__season-head"><svg></svg><h2>花</h2></div></section>');
  });

  it("wraps cards, empty notices and warnings in their own boxes", () => {
    expect(renderToStaticMarkup(<CardGrid>a</CardGrid>)).toBe('<div class="app__event-grid">a</div>');
    expect(renderToStaticMarkup(<EmptyState>b</EmptyState>)).toBe('<p class="app__empty">b</p>');
    expect(renderToStaticMarkup(<Notice>c</Notice>)).toBe('<p class="app__notice">c</p>');
  });

  it("lists links, each with what follows it outside the link", () => {
    expect(renderToStaticMarkup(<LinkList links={[{ href: "/a", label: "A", after: "（1件）" }]} />)).toBe('<ul class="app__links"><li><a href="/a">A</a>（1件）</li></ul>');
  });

  it("groups lists under small headings", () => {
    expect(renderToStaticMarkup(<LinkGroups groups={[{ key: "a", heading: "種類", list: <ul /> }]} />)).toBe('<div class="app__link-groups"><div><h3 class="app__link-heading">種類</h3><ul></ul></div></div>');
  });

  it("titles one item of a guide", () => {
    expect(renderToStaticMarkup(<GuideItem id="x" title="名所">{null}</GuideItem>)).toBe('<article class="app__guide-item" id="x"><h3>名所</h3></article>');
  });

  it("keeps the mark of an outbound link on the line of its last character, and says it opens a new tab", () => {
    const markup = renderToStaticMarkup(<OfficialLink to={{ name: "公式サイト", url: "https://example.com/" }} />);
    expect(markup).toContain('<span class="app__guide-text">公式サイ<span class="app__guide-end">ト<svg');
    expect(markup).toContain('target="_blank" rel="noopener" data-outbound="official"');
    expect(markup).toContain('<span class="bu-entity__sr">（新しいタブで開きます）</span>');
  });
});
