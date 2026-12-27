import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import events from "../(site)/events/page.tsx?raw";
import home from "../(site)/page.tsx?raw";
import { CategoryLinks, LoadedCategoryLinks, categoriesWithRecords } from "./CategoryLinks";
import places from "./PlacePages.tsx?raw";

const categories = [
  { slug: "library", name: "図書館" },
  { slug: "sports", name: "体育館・スポーツ施設" },
];

describe("links from a list to its categories", () => {
  it("are plain links to the category lists search engines may index, since the filters of the panel are form fields that a crawler does not follow and the home page was the only way in", () => {
    const markup = renderToStaticMarkup(<CategoryLinks path="/facilities" label="公共施設" categories={categories} current={[]} />);
    expect(markup).toContain("<h2>種類から探す</h2>");
    expect(markup).toContain('aria-label="公共施設の種類"');
    expect(markup).toContain('href="/facilities?category=library"');
    expect(markup).toContain('href="/facilities?category=sports"');
  });

  it("leave out the category already shown, and disappear when no other is left", () => {
    const one = renderToStaticMarkup(<CategoryLinks path="/facilities" label="公共施設" categories={categories} current={["library"]} />);
    expect(one).not.toContain("category=library");
    expect(one).toContain("category=sports");
    expect(renderToStaticMarkup(<CategoryLinks path="/facilities" label="公共施設" categories={categories} current={["library", "sports"]} />)).toBe("");
  });

  it("offer only categories with something to show, since an empty list is closed to search engines and of no use to a reader", async () => {
    const hasRecords = vi.fn(async (category: { slug: string }) => category.slug === "sports");
    expect(await categoriesWithRecords(Promise.resolve(categories), hasRecords)).toEqual([categories[1]]);
    expect(hasRecords).toHaveBeenCalledTimes(2);
  });

  it("come after the list itself and are left out when they cannot be read, so a slow or failed count never holds back or breaks the results", async () => {
    const links = { path: "/facilities", label: "公共施設", current: [] };
    expect(renderToStaticMarkup(await LoadedCategoryLinks({ ...links, load: async () => categories }))).toContain("category=library");
    expect(renderToStaticMarkup(await LoadedCategoryLinks({ ...links, load: async () => Promise.reject(new Error("timeout")) }))).toBe("");
    for (const page of [events, places]) expect(page).not.toContain("shownCategories");
  });

  it("stand below the results on the lists of events, facilities, spots and workspaces, so they do not push the first result down on a phone", () => {
    for (const page of [events, places]) {
      expect(page).toMatch(/<Pagination[\s\S]*?\/>\s*<LaterCategoryLinks\s/);
    }
    expect(home).toContain('from "../_site/CategoryLinks"');
  });
});
