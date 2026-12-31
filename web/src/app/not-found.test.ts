import { describe, expect, it } from "vitest";
import site from "./(site)/not-found.tsx?raw";
import siteCss from "@/area/page.css?raw";
import root from "./not-found.tsx?raw";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NotFoundContent } from "./_site/NotFoundContent";

describe("not found pages", () => {
  it("draws the header and footer itself only for URLs that match no page, since the site layout is not around it there", () => {
    expect(root).toContain("<SiteHeader />");
    expect(root).toContain("<SiteFooter />");
    expect(root).toContain("<NotFoundContent />");
  });

  it("leaves the header to the site layout when a site page says not found, so the header is not drawn twice", () => {
    expect(site).not.toContain("SiteHeader");
    expect(site).not.toContain("SiteFooter");
    expect(site).toContain("<NotFoundContent />");
  });

  it("keeps both out of search results", () => {
    for (const page of [root, site]) expect(page).toContain("robots: { index: false, follow: true }");
  });

  it("says first that the event may be over and leads to this weekend's events, since most people who land here searched for an event that has ended", () => {
    const markup = renderToStaticMarkup(createElement(NotFoundContent));
    expect(markup).toContain("終了したイベントか、URLの間違いかもしれません。");
    expect(markup).toContain('href="/events?date=weekend"');
    expect(markup).toContain('href="/events?date=weekend&amp;category=kids"');
    expect(markup.indexOf("date=weekend")).toBeLessThan(markup.indexOf('href="/facilities"'));
    expect(siteCss).toMatch(/\.app__empty \+ \.bu-shortcuts \{\s*margin-top: 20px/);
  });
});
