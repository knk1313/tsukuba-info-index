import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SEASON_GUIDES } from "@/lib/seasons";
import { SeasonIndexContent } from "./_site/SeasonIndex";
import { SeasonContent } from "./_site/SeasonPage";

const pages = import.meta.glob<string>(["./_site/*.{ts,tsx}", "./(site)/**/*.tsx", "../lib/*.ts", "../lib/seasons/*.ts", "../lib/search/*.ts", "../components/*.tsx", "!../**/*.test.{ts,tsx}"], {
  query: "?raw",
  import: "default",
  eager: true,
});

const EXPLAINS_THE_SCREEN = /を押すと|から探せます|探し直せます|に戻れます|選べるように|だけを載せています|自動で消え|の一覧は下に/;

describe("words on the public pages (docs/site-copy.md)", () => {
  it("use none of the listed phrases, which tell where to press, what a link does or how the page was put together, all of which the screen already shows", () => {
    expect(Object.keys(pages).length).toBeGreaterThan(80);
    for (const [path, source] of Object.entries(pages)) {
      for (const line of source.split("\n")) expect(line, path).not.toMatch(EXPLAINS_THE_SCREEN);
    }
  });

  it("go from the heading of a season page straight to its links, with no paragraph that introduces the page", () => {
    const now = new Date("2026-12-28T12:00:00+09:00");
    const flowers = SEASON_GUIDES.map((guide) => <SeasonContent key={guide.slug} guide={guide} events={[]} now={now} />);
    for (const page of [<SeasonIndexContent key="index" themes={[]} now={now} />, ...flowers]) {
      expect(renderToStaticMarkup(page)).not.toContain("bu-entity__summary");
    }
  });

  it("introduce a place in two sentences at most, without repeating the number of trees from its facts, and let a place go without an introduction", () => {
    for (const { name, lead, facts } of SEASON_GUIDES.flatMap((guide) => guide.spots)) {
      if (!lead) continue;
      expect(lead.split("。").filter(Boolean).length, name).toBeLessThanOrEqual(2);
      for (const { term, value } of facts) if (term === "本数") expect(lead, name).not.toContain(value);
    }
  });
});
