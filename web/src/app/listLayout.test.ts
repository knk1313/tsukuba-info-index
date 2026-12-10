import { describe, expect, it } from "vitest";
import events from "./(site)/events/page.tsx?raw";
import places from "./_site/PlacePages.tsx?raw";
import css from "./site.css?raw";

function block(source: string, header: string): string {
  const start = source.indexOf(header);
  if (start < 0) return "";
  let depth = 0;
  for (let i = source.indexOf("{", start); i < source.length; i++) {
    if (source[i] === "{") depth++;
    if (source[i] === "}" && --depth === 0) return source.slice(source.indexOf("{", start) + 1, i);
  }
  return "";
}

describe("list pages with filters (events, facilities, spots, areas)", () => {
  it("keeps the filter panel beside the results on wide screens and stacks them at 960px, where the results would drop to one card per row", () => {
    expect(css).not.toMatch(/@media \(max-width: 800px\) \{\s*\.app__events \{/);
    expect(block(css, "@media (max-width: 960px)")).toMatch(/\.app__events \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
  });

  it("folds the filters into the 絞り込み button at the same 960px, through the template's breakpoint option, never showing the full panel above the results", () => {
    for (const source of [events, places]) {
      expect(source).toMatch(/<FilterPanel\b[^>]*breakpoint=\{960\}/);
    }
    expect(css).not.toContain(".bu-filter--auto");
  });
});
