import { describe, expect, it } from "vitest";
import layout from "../app/layout.tsx?raw";
import regular from "@fontsource/noto-sans-jp/400.css?raw";
import bold from "@fontsource/noto-sans-jp/700.css?raw";
import { centerNotoSansJp, NOTO_SANS_JP_METRICS, overrideMetrics } from "./fontMetrics";

const pkgCss = (weight: string) => (weight === "400" ? regular : bold);

describe("Noto Sans JP sits in the vertical center of its line box", () => {
  it("records the metrics of the shipped font: hhea ascent 1160 and descent 288 against an ideographic em box of 880 over and 120 under the baseline, per 1000 units", () => {
    expect(NOTO_SANS_JP_METRICS).toEqual({ ascent: 1160, descent: 288, emTop: 880, emBottom: 120 });
  });

  it("splits the same 1.448em content height evenly around the middle of the ideographic em box, so kana and kanji no longer sit 0.056em low beside a checkbox, an icon or a badge", () => {
    const { ascent, descent } = overrideMetrics(NOTO_SANS_JP_METRICS);
    expect(ascent).toBe("110.4%");
    expect(descent).toBe("34.4%");
  });

  it("keeps the line height of line-height: normal unchanged, so only the glyph position moves and no layout grows or shrinks", () => {
    const { ascent, descent } = overrideMetrics(NOTO_SANS_JP_METRICS);
    expect(parseFloat(ascent) + parseFloat(descent)).toBeCloseTo(144.8, 6);
  });

  it("centers ideographs rather than Latin capitals, accepting that Latin text now sits 0.056em higher than the font designed, since the template is a Japanese blog", () => {
    const { ascent, descent } = overrideMetrics(NOTO_SANS_JP_METRICS);
    const middle = (parseFloat(ascent) - parseFloat(descent)) / 2 / 100;
    expect(middle).toBeCloseTo((880 - 120) / 2 / 1000, 6);
  });

  it("adds the overrides to every @font-face of the 400 and 700 files of @fontsource/noto-sans-jp, whose 124 unicode-range subsets each need them", () => {
    for (const weight of ["400", "700"]) {
      const out = centerNotoSansJp().transform(pkgCss(weight), `/x/node_modules/@fontsource/noto-sans-jp/${weight}.css`);
      const faces = out?.match(/@font-face \{[^}]*\}/g) ?? [];
      expect(faces.length).toBe(124);
      for (const face of faces) {
        expect(face).toContain("ascent-override: 110.4%;");
        expect(face).toContain("descent-override: 34.4%;");
        expect(face).toContain("line-gap-override: 0%;");
      }
    }
  });

  it("leaves every other stylesheet untouched, including the other fonts of @fontsource", () => {
    const plugin = centerNotoSansJp();
    expect(plugin.transform("@font-face { font-family: X; }", "/x/node_modules/@fontsource/inter/400.css")).toBeUndefined();
    expect(plugin.transform("a { color: red; }", "/x/src/styles/tokens.css")).toBeUndefined();
  });

  it("runs in both the dev server and the build through the stylesheet generated from it, since Next.js cannot run a Vite plugin", () => {
    expect(layout).toContain('import "@/styles/noto-sans-jp.css";');
  });
});
