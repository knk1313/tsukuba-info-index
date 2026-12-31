import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import tokens from "../styles/tokens.css?raw";
import css from "./CountShade.css?raw";
import { ShadeLegend, shadeClass, shadeLabels, shadeLevel, type ShadeSteps } from "./CountShade";

const STEPS: ShadeSteps = [1, 10, 20, 50];

describe("the shade of a number of events", () => {
  it("goes up one level at each step, starting from none, and stays at the top level however large the number", () => {
    expect([0, 1, 9, 10, 19, 20, 49, 50, 400].map((count) => shadeLevel(count, STEPS))).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it("is one look for every place that shades a number: the days of the calendar and the areas of the map only bring their own steps, never their own colours, while the picture of opening hours shades time and not a number", () => {
    expect(shadeClass(12, STEPS)).toBe("bu-shade is-level2");
    const area = import.meta.glob<string>(["../area/*.css", "!../area/OpenWeek.css"], { query: "?raw", import: "default", eager: true });
    for (const [file, other] of Object.entries(area)) expect(other, file).not.toMatch(/--shade|color-mix\(in srgb, var\(--color-(success|info)\)/);
  });

  it("words the steps from the same numbers that decide the shade, so the legend cannot drift away from it", () => {
    expect(shadeLabels(STEPS)).toEqual(["0件", "1〜9件", "10〜19件", "20〜49件", "50件以上"]);
    expect(renderToStaticMarkup(<ShadeLegend label="これからの催し" steps={STEPS} />)).not.toContain("0件</li><li>1");
    const words = (zero: boolean) => renderToStaticMarkup(<ShadeLegend label="催し" steps={STEPS} withZero={zero} />).replace(/<[^>]*>/g, "|").split("|").filter(Boolean);
    expect(words(false)).toEqual(["催し", "1〜9件", "10〜19件", "20〜49件", "50件以上"]);
    expect(words(true)[1]).toBe("0件");
  });

  it("gets an edge where the browser drops background colours (forced colours), since there the fill alone would leave no shape", () => {
    expect(css).toMatch(/@media \(forced-colors: active\) \{\s*\.bu-shade \{\s*border: 1px solid;/);
  });

  const theme = (selector: string) => tokens.slice(tokens.indexOf(`${selector} {`), tokens.indexOf("}", tokens.indexOf(`${selector} {`)));
  const hex = (block: string, name: string) => {
    const value = block.match(new RegExp(`--color-${name}:\\s*#([0-9a-f]{6});`))![1];
    return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16));
  };
  const luminance = (rgb: number[]) => {
    const [r, g, b] = rgb.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: number[], b: number[]) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  it("keeps the text at 4.5:1 or more on every level, and each level at least 1.05 times apart from the one before, in both themes, with the number always written beside it", () => {
    const share = (level: number) => Number(css.match(new RegExp(`\\.bu-shade\\.is-level${level} \\{\\s*--shade: (\\d+)%;`))?.[1]) / 100;
    expect(css).toMatch(/\.bu-shade\.is-level0 \{\s*background: var\(--color-surface-muted\);/);
    for (const selector of [":root", ':root[data-theme="dark"]']) {
      const [muted, surface, tone, text, on] = ["surface-muted", "surface", "success", "text", "on-accent"].map((name) => hex(theme(selector), name));
      const mixed = (level: number) => tone.map((v, i) => v * share(level) + surface[i] * (1 - share(level)));
      const grounds = [muted, mixed(1), mixed(2), mixed(3), mixed(4)];
      for (const ground of grounds.slice(0, 4)) expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(on, grounds[4])).toBeGreaterThanOrEqual(4.5);
      grounds.slice(1).forEach((ground, i) => expect(contrast(ground, grounds[i]), `${selector} level ${i + 1}`).toBeGreaterThanOrEqual(1.05));
    }
  });
});
