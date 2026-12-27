import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { FilterPanel } from "@/components";
import css from "./site.css?raw";

const start = css.indexOf("@media (scripting: enabled) and (max-width: 960px)");
const rules = start < 0 ? "" : css.slice(start, css.indexOf("\n}\n", start));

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
