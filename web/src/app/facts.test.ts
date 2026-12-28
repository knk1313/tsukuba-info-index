import { describe, expect, it } from "vitest";
import site from "./site.css?raw";

function rule(selector: string): string {
  const start = site.indexOf(`${selector} {`);
  return start < 0 ? "" : site.slice(start, site.indexOf("}", start));
}

describe("a label and its value in the facts list read as one line", () => {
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
