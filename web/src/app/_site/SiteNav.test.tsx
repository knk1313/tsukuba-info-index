import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SiteNav } from "./SiteNav";

const path = vi.hoisted(() => ({ value: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.value }));

const current = (pathname: string) => {
  path.value = pathname;
  return renderToStaticMarkup(<SiteNav />).match(/href="([^"]+)" aria-current="page"/)?.[1];
};

describe("site navigation", () => {
  it("leads to the season page next to the events, since both answer what is on now", () => {
    path.value = "/";
    const inline = renderToStaticMarkup(<SiteNav />).split("</ul>")[0];
    expect([...inline.matchAll(/<a[^>]*>([^<]+)</g)].map((m) => m[1])).toEqual(["イベント", "季節", "公共施設", "公園・スポット", "作業場所", "地域"]);
  });

  it("marks 季節 as the current place on the season page and on each flower page below it", () => {
    expect(current("/seasons")).toBe("/seasons");
    expect(current("/seasons/ume")).toBe("/seasons");
    expect(current("/events/abc")).toBe("/events");
  });
});
