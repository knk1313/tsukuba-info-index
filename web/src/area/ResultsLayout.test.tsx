import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FilterPanel } from "../components/FilterPanel";
import css from "./ResultsLayout.css?raw";
import { ResultsBar, ResultsLayout } from "./ResultsLayout";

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

const start = css.indexOf("@media (scripting: enabled) and (max-width: 960px)");
const rules = start < 0 ? "" : css.slice(start, css.indexOf("\n}\n", start));

describe("results beside their filters", () => {
  it("puts the filter before a column holding a bar with the count and the sort", () => {
    const markup = renderToStaticMarkup(
      <ResultsLayout filter={<aside />}>
        <ResultsBar summary="3件" sort={<select />} />
      </ResultsLayout>,
    );
    expect(markup).toBe('<div class="app__events"><aside></aside><div class="app__events-main"><div class="app__events-bar"><span>3件</span><select></select></div></div></div>');
  });

  it("keeps the filter panel beside the results on wide screens and stacks them at 960px, where the results would drop to one card per row", () => {
    expect(css).not.toMatch(/@media \(max-width: 800px\) \{\s*\.app__events \{/);
    expect(block(css, "@media (max-width: 960px)")).toMatch(/\.app__events \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
  });
});

describe("the filters of a list before its script has run", () => {
  it("stand folded into the 絞り込み button from the first paint on narrow screens, so the results do not jump up when the script folds them", () => {
    expect(rules).toMatch(/\.app__events \.bu-filter:not\(\.is-enhanced\) \.bu-filter__panel \{\s*display: none;/);
    expect(rules).toMatch(/\.app__events \.bu-filter:not\(\.is-enhanced\) \.bu-filter__open \{\s*display: inline-flex;/);
  });

  it("cannot be opened for the moment between the first paint and the script, which is the price of a page that stays still", () => {
    expect(rules).not.toContain("animation");
  });

  it("aim at the classes the panel is really drawn with on the server", () => {
    const markup = renderToStaticMarkup(<FilterPanel breakpoint={960} groups={[]} values={{}} action="/events" clearHref="/events" />);
    expect(markup).not.toMatch(/<[a-z]+[^>]*class="[^"]*is-enhanced/);
    for (const name of ["bu-filter", "bu-filter__panel", "bu-filter__open"]) expect(markup).toMatch(new RegExp(`class="[^"]*\\b${name}\\b`));
  });

  it("stay open where scripts are off or the browser cannot tell, since the button does nothing there and the form works without a script", () => {
    expect(rules).not.toBe("");
    expect(css.replace(rules, "")).not.toContain(".bu-filter__panel");
  });
});
