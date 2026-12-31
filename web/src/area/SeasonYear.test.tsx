import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import css from "./SeasonYear.css?raw";
import { SeasonYear, type YearRow } from "./SeasonYear";

const rows: YearRow[] = [
  { slug: "a", name: "初春", href: "#a", when: "1月上旬", on: true, marks: [{ left: 0, width: 2, state: "on" }] },
  { slug: "b", name: "花火", href: null, when: "8月上旬", on: false, marks: [{ left: 60, width: 1, state: "coming" }] },
  { slug: "c", name: "梅", href: "/flowers", when: "2月", on: false, marks: [] },
];
const markup = renderToStaticMarkup(<SeasonYear months={[1, 2]} today={3} rows={rows} notes={["注一", "注二"]} />);
const items = markup.split("<li>").slice(1);

describe("the year of seasons", () => {
  it("makes the whole row the link, to a heading on this page or to another page, so a thin mark is as easy to press as the name", () => {
    expect(items[0]).toMatch(/^<a class="[^"]*" href="#a">.*<\/a><\/li>/);
    expect(items[2]).toMatch(/^<a class="[^"]*" href="\/flowers">/);
    expect(css).toMatch(/\.app__year-row \{[^}]*min-height: 32px;/);
  });

  it("leaves a season with nowhere to go as plain text", () => {
    expect(items[1]).toMatch(/^<div class="app__year-row is-plain">/);
    expect(items[1]).not.toContain("<a ");
  });

  it("says in words which seasons are on now, since the darker mark alone does not reach every reader", () => {
    expect(items.map((item) => item.includes("いま時期"))).toEqual([true, false, false]);
  });

  it("hides the drawing from screen readers, which get the same times as text", () => {
    expect(markup).toContain('class="app__year-axis" aria-hidden="true"');
    expect(markup).toContain('class="app__year-today" aria-hidden="true"');
    expect(markup.match(/class="app__year-track" aria-hidden="true"/g)).toHaveLength(3);
  });

  it("states each note it is given under the chart", () => {
    expect(markup).toContain('<p class="app__guide-note">注一</p><p class="app__guide-note">注二</p></section>');
  });

  it("names every other month where twelve numbers would touch, on the narrowest phones", () => {
    expect(css).toMatch(/@media \(max-width: 359px\) \{\s*\.app__year-axis > :nth-child\(even\) \{\s*visibility: hidden;/);
  });

  it("keeps a one-day mark wide enough to see and inside the chart", () => {
    expect(css).toMatch(/\.app__year-mark \{[^}]*--size: 10px;[^}]*min-width: var\(--size\);/);
    expect(css).toMatch(/\.app__year-track \{[^}]*overflow: hidden;/);
  });

  it("moves a mark that begins in the last days of the twelfth month back inside the edge, so its round end is never cut off", () => {
    expect(css).toMatch(/\.app__year-mark \{[^}]*left: min\(var\(--left\), calc\(100% - var\(--size\)\)\);/);
    expect(css).toMatch(/\.app__year-mark\.is-on \{\s*--size: 14px;/);
  });

  it("writes 月 beside the numbers only where each month is at least 32px wide, since 10月 broke into two lines on a phone held sideways", () => {
    expect(css).toMatch(/@media \(min-width: 760px\) \{\s*\.app__year-axis \.app__year-unit \{\s*display: inline;/);
  });
});
