import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import home from "../(site)/page.tsx?raw";
import tokens from "../../styles/tokens.css?raw";
import { CityTiles } from "./CityTiles";
import css from "./CityTiles.css?raw";
import regionPages from "./RegionPages.tsx?raw";

const city = (slug: string, name: string, events: number, total = events) => ({ slug, name, events, total });
const CITIES = [city("tsukuba", "つくば市", 38, 76), city("moriya", "守谷市", 3, 9), city("toride", "取手市", 0, 4)];
const render = (cities = CITIES, withTotal = false) => renderToStaticMarkup(<CityTiles cities={cities} withTotal={withTotal} />);
const tiles = (markup: string) => [...markup.matchAll(/<li class="app__city-tile[^>]*>.*?<\/li>/g)].map((m) => m[0]);

describe("CityTiles", () => {
  it("links each tile to the page of its city by the name alone, the same words as the plain list before it, and writes the number of coming events beside the link", () => {
    const [tsukuba] = tiles(render());
    expect(tsukuba).toContain('<a class="app__city-link" href="/areas/tsukuba">つくば市</a>');
    expect(tsukuba).toContain("催し 38件");
    expect(tsukuba.replace(/<a.*?<\/a>/, "")).not.toContain("つくば市");
  });

  it("adds the number of all records only where asked, so the list of regions keeps its totals and the home page stays short", () => {
    expect(render()).not.toContain("全体");
    expect(tiles(render(CITIES, true))[0]).toContain("全体 76件");
  });

  it("orders the tiles by place on the map, whatever the order it is given", () => {
    const names = (markup: string) => [...markup.matchAll(/href="\/areas\/(\w+)"/g)].map((m) => m[1]);
    expect(names(render([...CITIES].reverse()))).toEqual(["tsukuba", "moriya", "toride"]);
  });

  it("leaves the cell of a city without records empty, neither named nor linked, since such a city is not offered anywhere on the site", () => {
    const markup = render();
    expect(tiles(markup)).toHaveLength(3);
    expect(markup).not.toContain("つくばみらい");
  });

  it("still links a city that was added to the database but has no place on the map yet, in a list below it, rather than guessing where it lies", () => {
    const markup = render([...CITIES, city("bando", "坂東市", 2, 5)], true);
    expect(tiles(markup)).toHaveLength(3);
    expect(markup).toContain('<ul class="app__links app__city-more"><li><a href="/areas/bando">坂東市</a> 催し 2件 全体 5件</li></ul>');
    expect(render()).not.toContain("app__city-more");
  });

  it("shows no empty map and no legend when there is no city at all, or none with a place", () => {
    expect(render([])).toBe("");
    const markup = render([city("bando", "坂東市", 2)]);
    expect(markup).not.toContain("app__city-map");
    expect(markup).toContain("坂東市");
  });

  it("marks north in the empty corner by 取手市, so the tiles read as a map, hides the mark from screen readers, and always keeps four rows, so the mark never lands on 守谷市 when the southern cities have no records", () => {
    expect(css.match(/grid-template-rows: repeat\(4, /g)).toHaveLength(2);
    expect(render()).toContain('<span class="app__city-north" aria-hidden="true">北</span>');
  });

  it("explains the shades with a short legend, and lists 0件 only when a tile has that shade", () => {
    const legend = (markup: string) => markup.match(/<div class="app__city-legend".*$/)?.[0].replace(/<[^>]*>/g, "|").split("|").filter(Boolean);
    expect(legend(render())).toEqual(["北", "これからの催し", "0件", "1〜9件", "10〜29件", "30件以上"]);
    expect(legend(render([CITIES[0]]))).toEqual(["北", "これからの催し", "1〜9件", "10〜29件", "30件以上"]);
  });

  it("breaks つくばみらい市 only after つくば, so it reads as two words in a narrow tile, and keeps the name itself unchanged", () => {
    expect(render([city("tsukubamirai", "つくばみらい市", 1)])).toContain(">つくば<wbr/>みらい市</a>");
    expect(css).toMatch(/\.app__city-link \{[^}]*word-break: keep-all;/);
  });

  it("makes the whole tile the target of its link and draws the focus ring around the tile, at least 60px tall", () => {
    expect(css).toMatch(/\.app__city-link::after \{[^}]*inset: 0;/);
    expect(css).toMatch(/\.app__city-link:focus-visible::after \{[^}]*outline: 2px solid var\(--color-focus\);/);
    expect(css).toContain("grid-template-rows: repeat(4, minmax(64px, auto));");
  });

  it("is plain HTML and CSS, without a client component", () => {
    expect(regionPages).not.toContain('"use client"');
    expect(render()).not.toContain("<script");
  });
});

describe("where the tile map stands", () => {
  it("takes its numbers from the counts already read to leave out empty cities, so no page asks the database for more", () => {
    expect(home.match(/regionCounts/g)).toHaveLength(2);
    expect(home).toContain("withRecords(all, regionCounts)");
    expect(regionPages).toContain("<CityTiles cities={cities} withTotal />");
  });
});

describe("the shades of the tiles", () => {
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

  it("keep the text at 4.5:1 or more on every step, and each step at least 1.1 times apart from the one before, in both themes", () => {
    const share = (level: number) => {
      const rule = new RegExp(`\\.app__city-level-${level} \\{\\s*background: color-mix\\(in srgb, var\\(--color-info\\) (\\d+)%, var\\(--color-surface\\)\\);`);
      return Number(css.match(rule)?.[1]) / 100;
    };
    expect(css).toMatch(/\.app__city-level-0 \{\s*background: var\(--color-surface\);/);
    expect(css).toMatch(/\.app__city-level-3 \{\s*background: var\(--color-info\);\s*color: var\(--color-on-accent\);/);
    for (const selector of [":root", ':root[data-theme="dark"]']) {
      const [surface, info, text, on] = ["surface", "info", "text", "on-accent"].map((n) => hex(theme(selector), n));
      const mixed = (level: number) => info.map((v, i) => v * share(level) + surface[i] * (1 - share(level)));
      const steps = [surface, mixed(1), mixed(2), info];
      for (const ground of steps.slice(0, 3)) expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(on, info)).toBeGreaterThanOrEqual(4.5);
      steps.slice(1).forEach((step, i) => expect(contrast(step, steps[i])).toBeGreaterThanOrEqual(1.1));
    }
  });
});
