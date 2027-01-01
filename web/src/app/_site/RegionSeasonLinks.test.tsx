import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import region from "./RegionPages.tsx?raw";
import source from "./RegionSeasonLinks.tsx?raw";
import { RegionSeasonLinks } from "./RegionSeasonLinks";

describe("links from a region to the season pages", () => {
  const html = renderToStaticMarkup(<RegionSeasonLinks links={[{ label: "土浦市の梅の名所（2か所）", href: "/seasons/ume#tsuchiura" }]} />);

  it("lead to the municipality's place on each page, and then to the page of all season things", () => {
    expect([...html.matchAll(/<a href="([^"]*)">([^<]*)<\/a>/g)].map((m) => [m[1], m[2]])).toEqual([
      ["/seasons/ume#tsuchiura", "土浦市の梅の名所（2か所）"],
      ["/seasons", "季節の催し"],
    ]);
  });

  it("load the page anew with a plain link, since the router looks for the municipality while the page still says that it is loading, and then leaves the reader in the middle of the page", () => {
    expect(source).not.toMatch(/next\/link|platform\/link|LinkList/);
    expect(region).toContain("<RegionSeasonLinks links={seasons} />");
  });
});
