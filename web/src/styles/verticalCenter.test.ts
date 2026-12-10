import { describe, expect, it } from "vitest";
import alert from "../components/Alert.css?raw";
import card from "../components/ArticleCard.css?raw";
import event from "../components/EventCard.css?raw";
import place from "../components/PlaceCard.css?raw";
import review from "../components/ReviewComparison.css?raw";
import source from "../components/SourceAttribution.css?raw";
import { NOTO_SANS_JP_METRICS, overrideMetrics } from "./fontMetrics";
import tokens from "./tokens.css?raw";

function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
}

const ONE_LINE = "height: calc(1em * var(--leading-normal));";

describe("icons, badges and labels sit on the vertical middle of the text beside them", () => {
  it("names the middle of a line as --glyph-middle, 0.38 of the font size above the baseline, the point the font overrides make both the ideographic em box and the line box center on", () => {
    const { ascent, descent } = overrideMetrics(NOTO_SANS_JP_METRICS);
    const middle = (parseFloat(ascent) - parseFloat(descent)) / 2 / 100;
    expect(tokens).toContain(`--glyph-middle: ${middle};`);
    expect(middle).toBeCloseTo(0.38, 6);
  });

  it("centers a block icon on the first line of the text beside it by giving the icon box the height of one line, so a two-line message keeps the icon on its first line, with no pixel nudge tuned by eye", () => {
    for (const [css, selector] of [
      [alert, ".bu-alert__icon"],
      [event, ".bu-event__row dt"],
      [place, ".bu-place__row dt"],
    ] as const) {
      const body = rule(css, selector);
      expect(body, selector).toContain(ONE_LINE);
      expect(body, selector).toContain("align-items: center;");
      expect(body, selector).not.toContain("padding-top");
    }
  });

  it("raises the 13px external-link mark inside running text so its middle meets the middle of the glyphs, instead of a fixed -2px that ignores the font size", () => {
    for (const [css, selector] of [
      [source, ".bu-source a svg"],
      [review, ".bu-review__source svg"],
    ] as const) {
      expect(rule(css, selector), selector).toContain("vertical-align: calc(var(--glyph-middle) * 1em - 6.5px);");
    }
  });

  it("lifts the price badge at the head of a card title by the gap between the middles of the title and the badge text, which changes with the title size of each layout", () => {
    expect(rule(card, ".bu-card__title > .bu-card__badge")).toContain(
      "vertical-align: calc(var(--glyph-middle) * (var(--bu-card-title-size) - 1em));",
    );
    for (const [selector, size] of [
      [".bu-card--vertical .bu-card__title,\n.bu-card--horizontal .bu-card__title", "var(--text-lg)"],
      [".bu-card--compact .bu-card__title", "var(--text-base)"],
    ] as const) {
      const body = rule(card, selector);
      expect(body, selector).toContain(`font-size: ${size};`);
      expect(body, selector).toContain(`--bu-card-title-size: ${size};`);
    }
  });

  it("centers the small label of a review row in a box one value line tall, so a 12px label and a 14px value share one middle, keeping the line height token and adding no pixel nudge", () => {
    const body = rule(review, ".bu-review__values dt");
    expect(body).toContain("align-items: center;");
    expect(body).toContain("min-height: calc(var(--text-sm) * var(--leading-normal));");
    expect(body).not.toContain("line-height");
    expect(body).not.toContain("padding-top");
  });
});
