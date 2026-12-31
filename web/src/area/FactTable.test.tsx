import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import css from "./FactTable.css?raw";
import { FactTable } from "./FactTable";

function rule(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
}

describe("a label and its value in the facts list read as one line", () => {
  it("pairs each term with its value in a description list", () => {
    expect(renderToStaticMarkup(<FactTable facts={[{ term: "場所", value: "公園" }]} />)).toBe('<dl class="app__facts"><div><dt>場所</dt><dd>公園</dd></div></dl>');
  });

  it("draws nothing for no facts only when asked to, so a list that is always drawn keeps its markup", () => {
    expect(renderToStaticMarkup(<FactTable facts={[]} hideEmpty />)).toBe("");
    expect(renderToStaticMarkup(<FactTable facts={[]} />)).toBe('<dl class="app__facts"></dl>');
  });

  it("sits the bold label and the regular value on one baseline, so they stay level even when a browser takes the height of the two weights from different fonts (measured 1px apart at 14px when the bold weight falls back), and a value of two or more lines keeps the label on its first line", () => {
    expect(rule(".app__facts > div")).toContain("align-items: baseline;");
  });

  it("gives the label and the value one size and one line height through the list, with no pixel nudge tuned to one browser", () => {
    expect(rule(".app__facts")).toContain("font-size: var(--text-sm);");
    expect(rule(".app__facts")).toContain("line-height: var(--leading-relaxed);");
    for (const selector of [".app__facts dt", ".app__facts dd"]) {
      const body = rule(selector);
      expect(body, selector).not.toBe("");
      expect(body, selector).not.toMatch(/font-size|line-height|padding|position|transform|margin-top/);
    }
  });
});
