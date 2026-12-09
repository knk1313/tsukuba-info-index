import { describe, expect, it } from "vitest";

const sheets = import.meta.glob<string>("./*.css", { query: "?raw", import: "default", eager: true });

function selectors(css: string): string[] {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("}")
    .map((chunk) => chunk.slice(0, chunk.indexOf("{")).trim())
    .filter((selector) => selector.length > 0 && !selector.includes(";"));
}

describe("component style sheets", () => {
  it("finds every component style sheet", () => {
    expect(Object.keys(sheets).length).toBeGreaterThan(20);
  });

  it("puts each selector of a rule on its own line, ending every line but the last with a comma, so no two rules run together", () => {
    for (const [file, css] of Object.entries(sheets)) {
      for (const selector of selectors(css)) {
        const lines = selector.split("\n");
        for (const line of lines.slice(0, -1)) expect(line.trimEnd(), `${file}: ${selector}`).toMatch(/,$/);
      }
    }
  });

  it("has a body for every selector, so nothing dangles at the end of a file", () => {
    for (const [file, css] of Object.entries(sheets)) expect(css.trim(), file).toMatch(/\}$/);
  });
});
