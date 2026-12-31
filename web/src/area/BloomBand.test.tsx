import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BloomBand, type BloomBandData } from "./BloomBand";

const band: BloomBandData = {
  months: [{ month: 3, thirds: ["上", "中", "下"] }],
  count: 3,
  today: 1.5,
  rows: [
    { label: "早咲き", when: "3月上旬", where: "公園", start: 0, length: 1, on: false },
    { label: "遅咲き", when: "3月中旬〜下旬", where: "川沿い", start: 1, length: 2, on: true },
  ],
};
const render = (over: Partial<BloomBandData> = {}) => renderToStaticMarkup(<BloomBand band={{ ...band, ...over }} />);

describe("the band of blooming times", () => {
  it("keeps the kind, the time and the places of every row as text", () => {
    for (const { label, when, where } of band.rows) {
      expect(render()).toContain(label);
      expect(render()).toContain(`<dd class="app__bloom-when">${when}</dd><dd class="app__bloom-where">${where}</dd>`);
    }
  });

  it("hides the drawing from screen readers, which read the same times in the text", () => {
    const markup = render();
    expect(markup).toContain('class="app__bloom-axis" aria-hidden="true"');
    expect(markup.match(/class="app__bloom-track" aria-hidden="true"/g)).toHaveLength(2);
    expect(markup).toContain('class="app__bloom-today" aria-hidden="true"');
  });

  it("shows today only when it falls inside the band", () => {
    expect(render()).toContain("今日");
    expect(render({ today: null })).not.toContain("今日");
  });

  it("says in words which rows have their time now, since a bold name does not reach every reader", () => {
    expect(render().match(/いま時期/g)).toHaveLength(1);
  });
});
