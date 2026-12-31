import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GuideLinks, GuideNote, JumpLink, PageTitle } from "./PageText";

const html = renderToStaticMarkup;

describe("the words a page is made of", () => {
  it("make the title the one h1, and break it only between words when the page asks for that", () => {
    expect(html(<PageTitle>公園を探す</PageTitle>)).toBe('<h1 class="app__page-title">公園を探す</h1>');
    expect(html(<PageTitle keepWords>公園を探す</PageTitle>)).toBe('<h1 class="app__page-title app__home-title">公園を探す</h1>');
  });

  it("put a note in a paragraph, and links in a box or in a paragraph", () => {
    expect(html(<GuideNote>注</GuideNote>)).toBe('<p class="app__guide-note">注</p>');
    expect(html(<GuideLinks>リンク</GuideLinks>)).toBe('<div class="app__guide-links">リンク</div>');
    expect(html(<GuideLinks as="p">リンク</GuideLinks>)).toBe('<p class="app__guide-links">リンク</p>');
  });

  it("open a new tab only for a link to another site", () => {
    expect(html(<JumpLink href="#a">場所</JumpLink>)).toBe('<a class="app__guide-jump" href="#a">場所</a>');
    expect(html(<JumpLink href="/seasons">季節</JumpLink>)).toBe('<a class="app__guide-jump" href="/seasons">季節</a>');
    expect(html(<JumpLink href="https://example.com/">出典</JumpLink>)).toBe('<a class="app__guide-jump" href="https://example.com/" target="_blank" rel="noopener">出典</a>');
  });
});
