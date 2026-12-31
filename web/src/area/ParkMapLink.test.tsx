import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import css from "./ParkMapLink.css?raw";
import { ParkMapLink } from "./ParkMapLink";

const html = renderToStaticMarkup(<ParkMapLink href="/map" label="地図" />);

describe("the drawn way to a map", () => {
  it("is one link whose only text is the label, with the drawing hidden from screen readers", () => {
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain('href="/map"');
    expect(html.replace(/<[^>]+>/g, "")).toBe("地図");
    for (const svg of html.match(/<svg[^>]*>/g) ?? []) expect(svg).toContain('aria-hidden="true"');
  });

  it("is at least 44px tall", () => {
    expect(Number(css.match(/\.app__park-entry \{[^}]*min-height: (\d+)px/)?.[1])).toBeGreaterThanOrEqual(44);
  });
});
