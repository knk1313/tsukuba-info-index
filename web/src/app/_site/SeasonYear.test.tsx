import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import css from "./SeasonYear.css?raw";
import { SeasonYear } from "./SeasonYear";

const render = (day: string, shown: string[] = []) =>
  renderToStaticMarkup(<SeasonYear now={new Date(`${day}T12:00:00+09:00`)} shown={shown} />);
const rows = (markup: string) => markup.split("<li>").slice(1);
const rowOf = (markup: string, name: string) => rows(markup).find((part) => part.includes(`>${name}<`))!;

describe("the year of seasons", () => {
  it("makes the whole row the link, named by the season and its time, so a thin mark is as easy to press as the name", () => {
    const newyear = rowOf(render("2026-12-28", ["newyear"]), "初詣と初日の出");
    expect(newyear).toMatch(/^<a class="[^"]*" href="#newyear">.*<\/a><\/li>/);
    expect(newyear.replace(/<[^>]+>/g, "|")).toContain("初詣と初日の出|");
    expect(newyear).toContain("12月下旬〜1月上旬");
    expect(css).toMatch(/\.app__year-row \{[^}]*min-height: 32px;/);
  });

  it("leaves a season without events as plain text, never a link to a heading the page does not have", () => {
    const hanabi = rowOf(render("2026-12-28", ["newyear"]), "花火");
    expect(hanabi).not.toContain("<a ");
    expect(hanabi).toContain("8月上旬、9月中旬、11月上旬");
  });

  it("says in words which seasons are on now, since the darker mark alone does not reach every reader", () => {
    const markup = render("2027-03-25");
    expect(rows(markup).filter((part) => part.includes("いま時期")).map((part) => part.match(/app__year-name">([^<]+)/)![1])).toEqual(["梅", "桜"]);
  });

  it("hides the drawing from screen readers, which get the same times as text", () => {
    const markup = render("2026-12-28");
    expect(markup).toContain('class="app__year-axis" aria-hidden="true"');
    expect(markup).toContain('class="app__year-today" aria-hidden="true"');
    expect(markup.match(/class="app__year-track" aria-hidden="true"/g)).toHaveLength(12);
  });

  it("states whose dates the marks come from and that some coming ones are not announced, since a mark ahead of today looks like a set date", () => {
    expect(render("2026-12-28")).toMatch(/20\d\d〜20\d\d年の開催日と、花や紅葉の例年の見ごろから。次の日程がまだ出ていない催しもあります。<\/p>/);
  });

  it("says under the chart when ソメイヨシノ bloom, on phones too, where the times beside the marks are not shown", () => {
    expect(render("2026-12-28")).toContain('<p class="app__guide-note">桜は河津桜から八重桜まで。ソメイヨシノは3月下旬〜4月上旬。</p>');
  });

  it("names every other month where twelve numbers would touch, on the narrowest phones", () => {
    expect(css).toMatch(/@media \(max-width: 359px\) \{\s*\.app__year-axis > :nth-child\(even\) \{\s*visibility: hidden;/);
  });

  it("keeps a one-day festival wide enough to see and inside the chart", () => {
    expect(css).toMatch(/\.app__year-mark \{[^}]*--size: 10px;[^}]*min-width: var\(--size\);/);
    expect(css).toMatch(/\.app__year-track \{[^}]*overflow: hidden;/);
  });

  it("moves a mark that begins in the last days of the twelfth month back inside the edge, so its round end is never cut off, and says the exact time in words beside it", () => {
    expect(css).toMatch(/\.app__year-mark \{[^}]*left: min\(var\(--left\), calc\(100% - var\(--size\)\)\);/);
    expect(css).toMatch(/\.app__year-mark\.is-on \{\s*--size: 14px;/);
    expect(render("2026-12-28")).toMatch(/style="--left:9\d\.\d+%;width:/);
  });

  it("writes 月 beside the numbers only where each month is at least 32px wide, since 10月 broke into two lines on a phone held sideways", () => {
    expect(css).toMatch(/@media \(min-width: 760px\) \{\s*\.app__year-axis \.app__year-unit \{\s*display: inline;/);
  });
});
