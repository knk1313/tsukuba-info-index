import { describe, expect, it } from "vitest";
import filterPanel from "@/components/FilterPanel.css?raw";
import css from "./site.css?raw";

const LIST_NARROW = "@media (max-width: 960px)";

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

const normalize = (text: string) => text.replace(/\s+/g, " ").trim();

describe("list pages with filters (events, facilities, spots, areas)", () => {
  it("keeps the filter panel beside the results on wide screens and stacks them at 960px, where the results would drop to one card per row", () => {
    expect(css).not.toMatch(/@media \(max-width: 800px\) \{\s*\.app__events \{/);
    expect(block(css, LIST_NARROW)).toMatch(/\.app__events \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
  });

  it("folds the filters into the 絞り込み button whenever they are stacked, never showing the full panel above the results", () => {
    const template = normalize(block(filterPanel, "@media (max-width: 640px)"));
    const scoped = template.replace(/\.bu-filter--auto/g, ".app__events .bu-filter--auto");
    expect(scoped).toContain(".bu-filter__open { display: inline-flex; }");
    expect(normalize(block(css, LIST_NARROW))).toContain(scoped);
  });
});
