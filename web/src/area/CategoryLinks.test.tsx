import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CategoryLinks } from "./CategoryLinks";

const categories = [{ slug: "library", name: "図書館" }, { slug: "sports", name: "体育館" }];
const html = (current: string[]) => renderToStaticMarkup(<CategoryLinks path="/facilities" label="施設" categories={categories} current={current} />);

describe("links from a list to its categories", () => {
  it("are plain links, leave out the category already shown, and disappear when no other is left", () => {
    expect(html(["library"])).toContain('href="/facilities?category=sports"');
    expect(html(["library"])).not.toContain("category=library");
    expect(html(["library", "sports"])).toBe("");
  });
});
