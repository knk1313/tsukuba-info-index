import { NextRequest } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VisitCountState } from "./VisitCountState";
import state from "./VisitCountState.tsx?raw";
import page from "./page.tsx?raw";
import { GET as leaveOut } from "./off/route";
import { GET as countAgain } from "./on/route";
import robots from "../../robots.ts?raw";
import sitemap from "../../sitemap.ts?raw";
import footer from "../../_site/SiteFooter.tsx?raw";
import header from "../../_site/SiteHeader.tsx?raw";

describe("page to leave a browser out of the visit count", () => {
  it("marks the browser when /count/off is opened once, without a button to press, and reads where to go next from the address", () => {
    const response = leaveOut(new NextRequest("https://tsukuba-about.com/count/off?to=/events"));
    expect(response.headers.get("set-cookie")).toMatch(/^visit_count=off;/);
    expect(response.headers.get("location")).toBe("/events");
  });

  it("takes the mark away when /count/on is opened", () => {
    const response = countAgain(new NextRequest("https://tsukuba-about.com/count/on"));
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(response.headers.get("location")).toBe("/count");
  });

  it("says which state the browser is in and offers only the way to the other one", () => {
    const out = renderToStaticMarkup(<VisitCountState counted={false} />);
    expect(out).toContain("このブラウザは、集計から除いています。");
    expect(out).toContain('href="/count/on"');
    expect(out).not.toContain('href="/count/off"');
    const counted = renderToStaticMarkup(<VisitCountState counted />);
    expect(counted).toContain("このブラウザは、集計に入っています。");
    expect(counted).toContain('href="/count/off"');
    expect(counted).not.toContain('href="/count/on"');
  });

  it("claims no state before the browser's cookies are read, since the page itself is the same for everyone", () => {
    const html = renderToStaticMarkup(<VisitCountState counted={null} />);
    expect(html).not.toContain("集計から除いています");
    expect(html).not.toContain("集計に入っています");
  });

  it("changes the state with a plain link, since a prefetched or client-side move would set the mark unasked or leave the tag of the old state running", () => {
    expect(state).not.toContain("next/link");
    expect(renderToStaticMarkup(<VisitCountState counted />)).toMatch(/<a [^>]*href="\/count\/off"/);
  });

  it("reads the cookie again when the Back button restores the page, so it never shows the state from before the change", () => {
    expect(state).toContain('window.addEventListener("pageshow", notify);');
  });

  it("stays out of search results and is linked from nowhere, but is not named in robots.txt, which would show the address and hide the noindex", () => {
    expect(page).toContain("robots: { index: false, follow: false }");
    for (const source of [robots, sitemap, footer, header]) expect(source).not.toContain("/count");
  });
});
