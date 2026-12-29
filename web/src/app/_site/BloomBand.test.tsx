import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SEASON_GUIDES } from "@/lib/seasons";
import { SeasonContent } from "./SeasonPage";

const render = (slug: string, day: string) =>
  renderToStaticMarkup(<SeasonContent guide={SEASON_GUIDES.find((g) => g.slug === slug)!} events={[]} now={new Date(`${day}T12:00:00+09:00`)} />);
const section = (slug: string, day: string) => render(slug, day).split("咲く順番と、見られる場所</h2>")[1].split("</section>")[0];
const sakura = SEASON_GUIDES.find((g) => g.slug === "sakura")!;

describe("the order in which cherries bloom", () => {
  it("keeps the kind, the time and the places of every row as text, so nothing in the old table is lost to the drawing", () => {
    const markup = section("sakura", "2026-12-28");
    for (const { label, when, where } of sakura.tables[0].rows) {
      expect(markup).toContain(`<dt class="app__bloom-name">${label}</dt>`);
      expect(markup).toContain(`<dd class="app__bloom-when">${when}</dd>`);
      expect(markup).toContain(`<dd class="app__bloom-where">${where}</dd>`);
    }
  });

  it("hides the drawing from screen readers, which read the same times in the text", () => {
    const markup = section("sakura", "2027-03-25");
    expect(markup).toContain('class="app__bloom-axis" aria-hidden="true"');
    expect(markup.match(/class="app__bloom-track" aria-hidden="true"/g)).toHaveLength(5);
    expect(markup).toContain('class="app__bloom-today" aria-hidden="true"');
  });

  it("shows today only while cherries of some kind have their time", () => {
    expect(section("sakura", "2026-12-28")).not.toContain("今日");
    expect(section("sakura", "2027-03-25")).toContain("今日");
    expect(section("sakura", "2027-05-01")).not.toContain("今日");
  });

  it("says in words which kinds have their time now, since a bold name does not reach every reader", () => {
    expect(section("sakura", "2027-03-25").match(/いま時期/g)).toHaveLength(3);
    expect(section("sakura", "2026-12-28")).not.toContain("いま時期");
  });

  it("leaves the dated records of the plum park as a table", () => {
    const markup = render("ume", "2027-02-20");
    expect(markup).not.toContain("app__bloom");
    expect(markup).toContain("<td data-label=\"日\">2/19</td>");
  });
});
