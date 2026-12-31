import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AreaLinks } from "./AreaLinks";

describe("the links to the areas of a place", () => {
  it("joins the links with a comma, and shows nothing without an area", () => {
    const areas = [{ key: "a", name: "駅前", href: "/areas/a" }, { key: "b", name: "学園", href: "/areas/b" }];
    expect(renderToStaticMarkup(<AreaLinks areas={areas} />)).toBe('<a href="/areas/a">駅前</a>、<a href="/areas/b">学園</a>');
    expect(renderToStaticMarkup(<AreaLinks areas={[]} />)).toBe("");
  });
});
