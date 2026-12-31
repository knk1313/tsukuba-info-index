import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import css from "./Look.css?raw";
import { LookBand, LookTitle } from "./Look";
import { LookScene, SCENE } from "./LookScene";

const look = { sky: "#f8e0c9", ink: "#08131a" };
const rule = (selector: string) => css.match(new RegExp(`(?:^|\\})\\s*${selector.replace(/[.-]/g, "\\$&")} \\{([^}]*)\\}`))?.[1] ?? "";

describe("a title or a band drawn over a picture", () => {
  it("paints the sky behind and the ink on the letters, and keeps the heading it is given as it is", () => {
    const markup = renderToStaticMarkup(
      <LookTitle look={look} scene={<svg />}>
        <h1>見出し</h1>
      </LookTitle>,
    );
    expect(markup).toBe('<div class="app__look app__look--title" style="background-color:#f8e0c9;color:#08131a"><h1>見出し</h1><svg></svg></div>');
  });

  it("draws the band with nothing to read or press", () => {
    expect(renderToStaticMarkup(<LookBand look={look} scene={<svg />} />)).toBe('<div class="app__look app__look--band" style="background-color:#f8e0c9;color:#08131a"><svg></svg></div>');
  });

  it("layers the sky, what stands behind the outline, the outline, the foreground and then what stands at the right end, as decoration", () => {
    const art = { sky: <g id="sky" />, behind: <g id="behind" />, front: <g id="front" />, wide: <g id="wide" /> };
    const markup = renderToStaticMarkup(
      <LookScene art={art}>
        <g id="outline" />
      </LookScene>,
    );
    expect(markup).toMatch(/^<svg class="app__look-scene" viewBox="0 0 1032 240" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">/);
    expect([...markup.matchAll(/id="(\w+)"/g)].map((m) => m[1])).toEqual(["sky", "behind", "outline", "front", "wide"]);
    expect(markup).toContain(`<svg class="app__look-wide" x="${SCENE.wideLeft}"`);
  });

  it("shows what stands at the right end only on screens where the title ends before it", () => {
    expect(rule(".app__look-wide")).toContain("display: none");
    expect(css).toMatch(/@media \(min-width: 60em\) \{[\s\S]*\.app__look--title \.app__look-wide \{\s*display: block;/);
  });

  it("wraps the title before the art at the right end even when the reader enlarges the text", () => {
    const right = Number(css.match(/@media \(min-width: 60em\) \{\s*\.app__look--title \{[^}]*padding-right: ([\d.]+)%/)?.[1]);
    expect(right / 100).toBeGreaterThanOrEqual(1 - SCENE.wideLeft / SCENE.width);
  });

  it("fixes the height of the picture in CSS, so nothing moves while the page loads", () => {
    expect(rule(".app__look-scene")).toMatch(/position: absolute;[\s\S]*height: \d+px;/);
    expect(rule(".app__look--band")).toMatch(/height: \d+px;/);
  });

  it("prints the title in the normal text color with no picture, since browsers leave out backgrounds and white letters would vanish", () => {
    const print = css.slice(css.indexOf("@media print"));
    expect(print).toContain("color: var(--color-text) !important;");
    expect(print).toMatch(/\.app__look-scene \{\s*display: none;/);
  });

  it("hides the picture when the reader has forced their own colors, since those change the letters but not the drawing", () => {
    expect(css).toMatch(/@media \(forced-colors: active\) \{[\s\S]*\.app__look--band,\s*\.app__look-scene \{\s*display: none;/);
  });
});
