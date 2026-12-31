import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { OpenDay } from "./open-week";
import css from "./OpenWeek.css?raw";
import { HoursBands, OpenWeek } from "./OpenWeek";

const usual: OpenDay = { slots: [{ from: 570, to: 1140 }], closed: false, note: null };
const week: OpenDay[] = [usual, { slots: [], closed: true, note: null }, usual, usual, usual, { ...usual, note: "第2は休み" }, { slots: [], closed: false, note: null }];
const markup = renderToStaticMarkup(<OpenWeek week={week} />);
const days = markup.split(/<div class="app__open-day(?=[ "])/).slice(1);

describe("the week picture", () => {
  it("draws seven columns from Sunday, and writes 休 in a closed one instead of leaving it to color", () => {
    expect(days).toHaveLength(7);
    expect(days[1]).toContain("<b>休</b>");
    expect(days[1]).not.toContain("app__open-slot");
  });

  it("gives screen readers the same week in words and hides the drawing from them", () => {
    expect(markup).toContain('<p class="bu-entity__sr">');
    expect(markup).toContain("曜日は9:30〜19:00。");
    expect(markup).toContain('class="app__open-chart" aria-hidden="true"');
  });

  it("draws a day closed only on some weeks paler with the weeks on it, and writes 記載なし, not 休, where nothing is known", () => {
    expect(days[5]).toMatch(/^ has-note.*app__open-slot.*第2は休み/);
    expect(days[6]).toContain("記載なし");
  });

  it("marks no day in the markup, so a cached page does not say which day is today", () => {
    expect(markup).not.toContain("is-today");
  });

  it("runs a band from 6:00 to 24:00 and hides it from screen readers", () => {
    const band = renderToStaticMarkup(<HoursBands bands={[{ label: null, slots: [{ from: 360, to: 1440 }] }]} />);
    expect(band).toContain('<div class="app__band" aria-hidden="true">');
    expect(band).toContain("--from:0.00%;--to:100.00%");
  });
});

describe("forced colors, where the browser drops the backgrounds the pictures are made of", () => {
  const forced = css.slice(css.indexOf("@media (forced-colors: active)"));

  it("fills slots, bands and today with system colors, which are kept, and only outlines a slot under words so they stay legible", () => {
    expect(forced).toMatch(/\.app__open-slot,\s*\.app__band-slot \{\s*background: CanvasText;/);
    expect(forced).toMatch(/\.app__open-day\.has-note \.app__open-slot \{\s*border: 1px solid CanvasText;\s*background: Canvas;/);
    expect(forced).toMatch(/\.app__open-names \.is-today \{[^}]*background: Highlight;\s*color: HighlightText;/);
  });
});
