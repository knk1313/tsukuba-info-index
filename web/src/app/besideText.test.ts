import { describe, expect, it } from "vitest";
import placeCard from "../components/PlaceCard.css?raw";
import nearby from "./_site/NearbyMap.css?raw";
import seasonPage from "../area/GuideItem.tsx?raw";
import common from "../area/page.css?raw";
import site from "./site.css?raw";

function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
}

const MARK = ".app__guide-text svg,\n.app__guide-jump svg";

describe("text and marks beside a larger text share its vertical middle, computed from the sizes, with no pixel nudge tuned by eye", () => {
  it("lifts the 14px link of a section head from the baseline of the 18px heading to its middle, and keeps it on the first line of a heading that wraps; the link is moved, not centered as a box, because two links in one head carry their own padding", () => {
    expect(rule(common, ".app__section-head")).toContain("align-items: baseline;");
    const link = rule(site, ".app__section-head a");
    expect(link).toContain("position: relative;\n  top: calc(var(--glyph-middle) * (1em - var(--text-lg)));");
    expect(link).toContain("font-size: var(--text-sm);");
    expect(common).toMatch(/\.app__section-head h2,\n\.app__detail h2 \{\s*margin: 0;\s*font-size: var\(--text-lg\);/);
  });

  it("lifts the city on a map card to the middle of the 16px name before it", () => {
    expect(rule(site, ".app__season-card .app__season-name")).toContain("font-size: var(--text-base);");
    expect(rule(site, ".app__season-name span")).toContain("vertical-align: calc(var(--glyph-middle) * (var(--text-base) - 1em));");
  });

  it("centers the 40px close button of a map card on the first line of the name, 12px below the edge of the card", () => {
    const card = rule(site, ".app__season-card");
    expect(card).toContain("padding: 12px 48px 8px 16px;");
    expect(card).toContain("line-height: var(--leading-relaxed);");
    const close = rule(site, ".app__season-close");
    expect(close).toContain("height: 40px;");
    expect(close).toContain("top: calc(12px + (var(--text-base) * var(--leading-relaxed) - 40px) / 2);");
  });

  it("centers the number of a nearby park on the first line of its name, below the 12px of padding, the one line of kind and distance and the 6px gap of the card", () => {
    expect(rule(nearby, ".app__nearby-list .app__nearby-number")).toContain(
      "margin-top: calc(18px + var(--text-xs) * var(--leading-normal) + (var(--text-base) * var(--leading-normal) - 1.86em) / 2);",
    );
    expect(rule(nearby, ".app__nearby-number")).toContain("height: 1.86em;");
    expect(rule(placeCard, ".bu-place--compact")).toMatch(/gap: 6px;\s*padding: 12px 0;/);
    expect(rule(placeCard, ".bu-place__top")).toContain("font-size: var(--text-xs);");
    expect(rule(placeCard, ".bu-place--compact .bu-place__title")).toContain("font-size: var(--text-base);");
  });

  it("puts the external-link mark right after the last word of an official link, so a link of two lines does not hold the mark between its lines, and keeps the mark on the line of the last character, so it never starts a line alone; a word joiner between the two does not hold them in Chrome or Safari", () => {
    expect(seasonPage).toMatch(/<span className="app__guide-end">\s*\{to\.name\.slice\(-1\)\}\s*<ExternalIcon size=\{13\} \/>\s*<\/span>/);
    expect(rule(site, ".app__guide-end")).toContain("white-space: nowrap;");
    expect(rule(site, MARK)).toContain("vertical-align: calc(var(--glyph-middle) * 1em - 6.5px);");
  });

  it("centers the mark after the source of a bloom report on its date the same way, where it sat 1px high with no gap", () => {
    expect(MARK).toContain(".app__guide-jump svg");
    expect(rule(site, MARK)).toContain("margin-left: 4px;");
  });
});
