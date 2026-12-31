import { describe, expect, it } from "vitest";
import events from "./(site)/events/page.tsx?raw";
import places from "./_site/PlacePages.tsx?raw";
import css from "./site.css?raw";

describe("list pages with filters (events, facilities, spots, areas)", () => {

  it("folds the filters into the 絞り込み button at the same 960px, through the template's breakpoint option, never showing the full panel above the results", () => {
    for (const source of [events, places]) {
      expect(source).toMatch(/<FilterPanel\b[^>]*breakpoint=\{960\}/);
    }
    expect(css).not.toContain(".bu-filter--auto");
  });
});
