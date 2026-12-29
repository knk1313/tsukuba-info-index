import { describe, expect, it } from "vitest";
import { CENTERED_METRICS, GLYPH_MIDDLE, SHIPPED_METRICS, UNITS_PER_EM } from "./fontMetrics";

type Rounding = (length: number) => number;

const USED = [
  { size: 12, line: 12 },
  { size: 12, line: 16.8 },
  { size: 12, line: 18 },
  { size: 12, line: 21.6 },
  { size: 14, line: 14 },
  { size: 14, line: 21 },
  { size: 14, line: 25.2 },
  { size: 16, line: 24 },
  { size: 16, line: 28.8 },
  { size: 18, line: 27 },
];

const HEADINGS = [20, 22, 24, 28, 32].map((size) => ({ size, line: size * 1.5 }));

function glyphsBelowLineMiddle({ ascent, descent }: typeof SHIPPED_METRICS, { size, line }: (typeof USED)[number], round: Rounding, pixelRatio = 1) {
  const [em, height] = [size * pixelRatio, line * pixelRatio];
  const over = round((ascent / UNITS_PER_EM) * em);
  const under = round((descent / UNITS_PER_EM) * em);
  const baseline = over + Math.floor((height - over - under) / 2);
  return (baseline - GLYPH_MIDDLE * em - height / 2) / pixelRatio;
}

function worst(metrics: typeof SHIPPED_METRICS, round: Rounding, pixelRatio?: number) {
  return Math.max(...USED.map((text) => Math.abs(glyphsBelowLineMiddle(metrics, text, round, pixelRatio))));
}

const mac: Rounding = Math.round;
const iPhone: Rounding = Math.ceil;

describe("Noto Sans JP sits in the vertical center of its line in every browser", () => {
  it("writes the metrics into the font files, since Safari reads ascent-override only from 27.3 and showed the shipped metrics, up to 0.9px low, before that", () => {
    expect(worst(SHIPPED_METRICS, mac)).toBeGreaterThan(0.9);
    expect(worst(SHIPPED_METRICS, iPhone)).toBeGreaterThan(0.9);
  });

  it("keeps kana and kanji within half a pixel of the line middle in Safari on a Mac, which rounds ascent and descent to whole CSS pixels at any pixel ratio", () => {
    expect(worst(CENTERED_METRICS, mac)).toBeLessThan(0.5);
  });

  it("keeps the text sizes used beside icons within half a pixel in Safari on an iPhone, which rounds both up, except at 18px, where whole pixels allow no better than 0.66px with the same numbers", () => {
    for (const text of USED) {
      expect(Math.abs(glyphsBelowLineMiddle(CENTERED_METRICS, text, iPhone)), `${text.size}/${text.line}`).toBeLessThan(text.size === 18 ? 0.67 : 0.5);
    }
  });

  it("moves no heading of 20px or more farther from the middle than the shipped metrics did, accepting up to 0.9px on an iPhone or iPad, since no icon sits beside a heading", () => {
    for (const round of [mac, iPhone]) {
      for (const text of HEADINGS) {
        const now = Math.abs(glyphsBelowLineMiddle(CENTERED_METRICS, text, round));
        expect(now, `${text.size}`).toBeLessThanOrEqual(Math.abs(glyphsBelowLineMiddle(SHIPPED_METRICS, text, round)));
        expect(now, `${text.size}`).toBeLessThan(0.9);
      }
    }
  });

  it("keeps them within 0.35px in Chrome on a 2x or 3x screen, which rounds to device pixels", () => {
    for (const pixelRatio of [2, 3]) expect(worst(CENTERED_METRICS, mac, pixelRatio)).toBeLessThan(0.35);
  });

  it("does not split the height evenly around the glyph middle (1104 and 344): whole-pixel rounding then lifts 14px text 0.8px, the most common size beside an icon", () => {
    const even = { ascent: 1104, descent: 344 };
    expect((even.ascent - even.descent) / 2 / UNITS_PER_EM).toBeCloseTo(GLYPH_MIDDLE, 6);
    expect(glyphsBelowLineMiddle(even, { size: 14, line: 21 }, mac)).toBeCloseTo(-0.82, 2);
  });

  it("changes line-height: normal by no more than 0.01em, so no box whose height follows the font grows by a pixel at body size", () => {
    const height = (metrics: typeof SHIPPED_METRICS) => metrics.ascent + metrics.descent;
    expect(Math.abs(height(CENTERED_METRICS) - height(SHIPPED_METRICS))).toBeLessThanOrEqual(0.01 * UNITS_PER_EM);
  });
});
