import { describe, expect, it } from "vitest";
import site from "./(site)/not-found.tsx?raw";
import root from "./not-found.tsx?raw";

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
});
