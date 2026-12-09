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

  it("never marks a card, an alert or a menu item with a thick colored bar on its left edge, leaving only the thin gray line of quotes", () => {
    for (const [file, css] of Object.entries(sheets)) {
      expect(css, file).not.toMatch(/border-left-(width|color)/);
      expect(css, file).not.toMatch(/inset\s+[2-9]px\s+0\s+0/);
      for (const line of css.match(/border-left:[^;]*;/g) ?? []) expect(line, file).toMatch(/var\(--color-border\)/);
    }
  });

  it("draws the focus ring of the selected pill tab in the page color, since focus always lands on that ink-filled tab and an indigo ring inside it would barely show", () => {
    const tabs = sheets["./Tabs.css"];
    expect(tabs).toMatch(/\.bu-tabs--pill \.bu-tabs__tab\[aria-selected="true"\]:focus-visible \{\s*outline-color: var\(--color-bg\);/);
  });
});
