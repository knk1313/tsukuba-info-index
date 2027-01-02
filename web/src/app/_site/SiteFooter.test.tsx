import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { readSources } from "../../../scripts/template-sync.mts";
import { SiteFooter } from "./SiteFooter";

const html = renderToStaticMarkup(<SiteFooter />);
const sister = html.match(/<a[^>]*href="https:\/\/yokohama-kawasaki-about\.com"[^>]*>(.*?)<\/a>/);

describe("the footer of this site", () => {
  it("links to the top page of the site of 横浜・川崎 by its name alone, so that search engines that read this site can find the other one", () => {
    expect(sister?.[1]).toBe("横浜・川崎について");
  });

  it("lets search engines follow that link, since the same person runs both sites and nobody pays for it", () => {
    expect(sister?.[0]).not.toMatch(/nofollow|sponsored|ugc/);
  });

  it("does not count that link as a move to an official site, a booking page or a source, which are the results this site is measured by", () => {
    expect(sister?.[0]).not.toContain("data-outbound");
  });

  it("keeps the notice of external transmission first, and a gap between the two links", () => {
    expect(html.indexOf('href="/privacy"')).toBeLessThan(html.indexOf("yokohama-kawasaki-about.com"));
    expect(html).toContain('<span class="app__footer-links">');
  });

  it("belongs to this site alone, since the copy from the site of 横浜・川崎 would take the link away", () => {
    const shared = readSources(`${import.meta.dirname}/../../..`).flatMap(({ files }) => files);
    expect(shared).not.toContain("src/app/_site/SiteFooter.tsx");
  });
});
