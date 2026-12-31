import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CompoundPlaces } from "./CompoundPlaces";

describe("the related pages of a place", () => {
  it("stands as compact cards under the name they share, and is left out without any", () => {
    const markup = renderToStaticMarkup(<CompoundPlaces name="中央公園" places={[{ id: "a", name: "テニスコート", href: "/facilities/a", category: "体育館" }]} />);
    expect(markup).toContain("<h2>中央公園の関連ページ</h2>");
    expect(markup).toContain("bu-place--compact");
    expect(renderToStaticMarkup(<CompoundPlaces name="中央公園" places={[]} />)).toBe("");
  });
});
