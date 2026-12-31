import { describe, expect, it } from "vitest";

const sheets = import.meta.glob<string>("./*.css", { query: "?raw", import: "default", eager: true });
const syncedSheets = import.meta.glob<string>(["./*.css", "../canvas/*.css", "../area/*.css"], { query: "?raw", import: "default", eager: true });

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

  it("measures every height against the visible screen with dvh, never vh, since vh on a phone counts the area behind the address bar and pushes the foot of a dialog or a menu under it; no vh fallback is kept, as every browser the build targets knows dvh", () => {
    expect(Object.keys(syncedSheets).length).toBeGreaterThan(Object.keys(sheets).length);
    for (const [file, css] of Object.entries(syncedSheets)) expect(css, file).not.toMatch(/\d(vh|svh|lvh)\b/);
    expect(sheets["./Dialog.css"]).toContain("max-height: min(640px, calc(100dvh - 48px));");
    expect(sheets["./Dialog.css"]).toContain("max-height: min(85dvh, calc(100dvh - 24px));");
    expect(sheets["./NavDisclosure.css"]).toContain("max-height: calc(100dvh - 96px);");
  });

  it("zooms the photo of a hovered article card only for readers who have not asked for less motion, so it stays still for the others", () => {
    const card = sheets["./ArticleCard.css"];
    const start = card.indexOf("@media (prefers-reduced-motion: no-preference) {");
    expect(start).toBeGreaterThan(-1);
    const motion = card.slice(start, card.indexOf("\n}", start));
    expect(motion).toContain("transition: transform 0.3s;");
    expect(motion).toContain("transform: scale(1.03);");
    expect(card.replace(motion, "")).not.toMatch(/scale\(|transition: transform/);
  });

  it("keeps the short fades of color, border and shadow for every reader, since nothing moves across the screen; a transition of transform or of all longer than the 0.05s press of a button has to sit behind prefers-reduced-motion", () => {
    for (const [file, css] of Object.entries(syncedSheets)) {
      const always = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g, "");
      for (const [, duration, unit] of always.matchAll(/\b(?:transform|all) (\d*\.?\d+)(ms|s)\b/g)) {
        expect(Number(duration) / (unit === "ms" ? 1000 : 1), file).toBeLessThanOrEqual(0.05);
      }
    }
  });

  it("draws the focus ring of the selected pill tab in the page color, since focus always lands on that ink-filled tab and an indigo ring inside it would barely show", () => {
    const tabs = sheets["./Tabs.css"];
    expect(tabs).toMatch(/\.bu-tabs--pill \.bu-tabs__tab\[aria-selected="true"\]:focus-visible \{\s*outline-color: var\(--color-bg\);/);
  });

  describe("a focus ring drawn 2px wide and 2px outside a link is never cut by a box that clips its overflow", () => {
    const rule = (css: string, selector: string) => {
      const match = css.match(new RegExp(`(?:^|\\})\\s*${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{([^}]*)\\}`));
      expect(match, selector).not.toBeNull();
      return match![1];
    };
    const clipped = [
      ["./EventCard.css", ".bu-event__title", ".bu-event__title a:focus-visible"],
      ["./PlaceCard.css", ".bu-place__title", ".bu-place__title a:focus-visible"],
      ["./ArticleCard.css", ".bu-card__title", ".bu-card__title a:focus-visible"],
      ["./AuthorByline.css", ".bu-byline__text", "a.bu-byline__name:focus-visible"],
    ] as const;

    it("keeps the ring itself at 2px wide and 2px outside the link", () => {
      for (const [file, , focus] of clipped) {
        const body = rule(sheets[file], focus);
        expect(body, file).toContain("outline: 2px solid var(--color-focus);");
        expect(body, file).toContain("outline-offset: 2px;");
      }
    });

    it("widens the clipping box by 4px on every side with padding and pulls it back with the same negative margin, so the ring fits and the text stays where it was", () => {
      for (const [file, box] of clipped) {
        const body = rule(sheets[file], box);
        expect(body, file).toContain("overflow: hidden;");
        expect(body, file).toContain("padding: 4px;");
        expect(body, file).toContain("margin: -4px;");
      }
    });

    it("still cuts the event and place titles at two lines with an ellipsis, and grows their two-line min-height by the 8px of padding, since boxes size by border-box", () => {
      for (const [file, box] of clipped.slice(0, 2)) {
        const body = rule(sheets[file], box);
        expect(body, file).toContain("-webkit-line-clamp: 2;");
        expect(body, file).toContain("min-height: calc(1em * var(--leading-normal) * 2 + 8px);");
      }
      expect(sheets["./ArticleCard.css"]).toMatch(/min-height: calc\(1em \* var\(--leading-normal\) \* var\(--bu-card-title-lines\) \+ 8px\);/);
    });

    it("accepts that in the compact layouts, which have no side padding, the title box reaches 4px past the card's left and right edges, so a compact card needs 4px of room around it; where it has none, the ring itself would be cut by that edge anyway, and Safari lacks overflow-clip-margin, the one way to widen the clip without widening the box", () => {
      for (const [file, card] of [
        ["./ArticleCard.css", ".bu-card--compact"],
        ["./EventCard.css", ".bu-event--compact"],
        ["./PlaceCard.css", ".bu-place--compact"],
      ] as const) {
        expect(rule(sheets[file], card), file).toContain("padding: 12px 0;");
        expect(sheets[file], file).not.toContain("overflow-clip-margin");
      }
    });

    it("accepts that the 4px under the second line uncovers the top of a third line, which shows nothing: at line-height 1.5 a line keeps 0.25em above its em box, at least 4px because every title is 16px or larger", () => {
      const tokens = import.meta.glob<string>("../styles/tokens.css", { query: "?raw", import: "default", eager: true })["../styles/tokens.css"];
      expect(tokens).toContain("--leading-normal: 1.5;");
      expect(tokens).toContain("--text-base: 1rem;");
      for (const file of ["./EventCard.css", "./PlaceCard.css", "./ArticleCard.css"]) {
        const sizes = [...sheets[file].matchAll(/__title \{[^}]*font-size: var\((--text-[a-z]+)\)/g)].map((m) => m[1]);
        expect(sizes.length, file).toBeGreaterThan(0);
        for (const size of sizes) expect(["--text-base", "--text-lg"], file).toContain(size);
      }
    });
  });

  it("sets the options of a paired group in two columns under a first option that takes the whole row, since a list of wards is long and its names are short", () => {
    const css = Object.entries(sheets).find(([file]) => file.endsWith("FilterPanel.css"))?.[1] ?? "";
    expect(css).toMatch(/\.is-paired \.bu-filter__options \{\s*display: grid;\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
    expect(css).toMatch(/\.is-paired \.bu-filter__option:first-child \{\s*grid-column: 1 \/ -1;/);
  });
});
