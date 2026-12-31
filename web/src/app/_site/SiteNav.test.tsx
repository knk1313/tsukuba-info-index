import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { MENU, NOT_FOUND_LINKS } from "@/site/menu";
import { SECTIONS } from "@/site/sections";
import { SiteNav } from "./SiteNav";

const path = vi.hoisted(() => ({ value: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.value }));

const current = (pathname: string) => {
  path.value = pathname;
  return renderToStaticMarkup(<SiteNav />).match(/href="([^"]+)" aria-current="page"/)?.[1];
};

describe("site navigation", () => {
  it("leads to what the menu of the site lists, in that order", () => {
    path.value = "/";
    const inline = renderToStaticMarkup(<SiteNav />).split("</ul>")[0];
    expect([...inline.matchAll(/<a[^>]*href="([^"]+)"[^>]*>([^<]+)</g)].map(([, href, label]) => ({ label, href }))).toEqual(MENU);
  });

  it("has a menu that leads to each kind of record and then to the regions, and the page for a missing address leads there too", () => {
    for (const links of [MENU, NOT_FOUND_LINKS]) {
      const hrefs = links.map(({ href }) => href);
      expect(hrefs.filter((href) => Object.hasOwn(SECTIONS, href.slice(1)))).toEqual(Object.keys(SECTIONS).map((section) => `/${section}`));
      expect(hrefs.at(-1)).toBe("/areas");
    }
  });

  it("marks the kind as the current place on its list and on each page below it", () => {
    expect(current("/events")).toBe("/events");
    expect(current("/events/abc")).toBe("/events");
    expect(current("/spots/map")).toBe("/spots");
    expect(current("/calendar")).toBeUndefined();
  });
});
