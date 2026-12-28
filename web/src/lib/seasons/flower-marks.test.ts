import { describe, expect, it } from "vitest";
import css from "../../app/site.css?raw";
import { SEASON_GUIDES } from "./index";
import { FLOWER_MARKS, flowerSvg } from "./flower-marks";

const channel = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}
const looks = [...css.matchAll(/\.app__flower(?:--|\.is-)(\w+) \{([^}]*--petal[^}]*)\}/g)].map(([, name, rules]) => ({
  name,
  petal: rules.match(/--petal: (#\w{6})/)![1],
  edge: rules.match(/--edge: (#\w{6})/)![1],
  heart: rules.match(/--heart: (#\w{6})/)?.[1],
  text: rules.match(/[^-]color: (#\w{6})/)?.[1] ?? "#08131a",
}));
const PALEST_MAP = "#ffffff";

describe("flower marks", () => {
  it("has a flower for every page with a map, since the page name picks the flower", () => {
    for (const guide of SEASON_GUIDES) expect(FLOWER_MARKS[guide.slug]).toBeDefined();
  });

  it("tells the two flowers apart by shape and not by colour alone: cherry petals are notched, plum petals are round", () => {
    expect(FLOWER_MARKS.sakura.petals.match(/Z/g)).toHaveLength(5);
    expect(FLOWER_MARKS.sakura.petals.match(/L/g)).toHaveLength(10);
    expect(FLOWER_MARKS.ume.petals.match(/Z/g)).toHaveLength(5);
    expect(FLOWER_MARKS.ume.petals).not.toContain("L");
    expect(FLOWER_MARKS.ume.petals.match(/A/g)).toHaveLength(10);
  });

  it("clears the middle for a number, and draws the stamens only when nothing is written there", () => {
    expect(flowerSvg("sakura", true)).toContain("<circle");
    expect(flowerSvg("sakura", true)).not.toContain("var(--heart)");
    expect(flowerSvg("sakura", false)).toContain("var(--heart)");
    expect(flowerSvg("sakura", false)).not.toContain("<circle");
  });

  it("is hidden from screen readers, which hear the name of the place from the pin", () => {
    expect(flowerSvg("ume", false)).toContain('aria-hidden="true"');
  });

  it("shows its stamens in every colour, since the small flower beside a name has no number to cover them", () => {
    for (const { name, petal, heart } of looks) expect(contrast(heart!, petal), `${name}の芯`).toBeGreaterThanOrEqual(3);
  });

  it("drains the colour as the flowers go: dark grey once they fall, light grey when they are over, and white only without a report", () => {
    const petal = (name: string) => looks.find((look) => look.name === name)!.petal;
    for (const name of ["falling", "over"]) {
      const parts = [1, 3, 5].map((i) => parseInt(petal(name).slice(i, i + 2), 16));
      expect(Math.max(...parts) - Math.min(...parts), name).toBeLessThanOrEqual(16);
    }
    expect(contrast(petal("falling"), petal("over"))).toBeGreaterThanOrEqual(2);
    expect(contrast(petal("over"), petal("unreported"))).toBeGreaterThanOrEqual(1.8);
  });

  it("stands out from the pale map by its edge, and keeps its number readable on the petals, in every colour", () => {
    expect(looks.map((look) => look.name)).toEqual(["sakura", "ume", "unreported", "peak", "opening", "falling", "bud", "over"]);
    for (const { name, petal, edge, text } of looks) {
      expect(contrast(edge, PALEST_MAP), `${name}の縁`).toBeGreaterThanOrEqual(3);
      expect(contrast(text, petal), `${name}の文字`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
