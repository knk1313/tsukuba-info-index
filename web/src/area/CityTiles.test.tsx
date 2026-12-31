import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import css from "./CityTiles.css?raw";
import { CityTiles, type Tile, type TileGroup } from "./CityTiles";

const tile = (slug: string, label: string, events: number): Tile => ({ slug, href: `/areas/${slug}`, label, row: 1, col: 1, events, total: events + 1 });
const north = tile("north", "北町", 12);
const south = tile("south", "南|ケ谷区", 0);
const one: TileGroup[] = [{ key: "all", tiles: [north, south] }];
const two: TileGroup[] = [
  { key: "a", heading: { name: "青市", href: "/areas/a" }, tiles: [north] },
  { key: "b", heading: { name: "赤市", href: "/areas/b" }, tiles: [] },
];
const props = { steps: [1, 10, 20, 50] as const, legend: "催し" };
const render = (over: Partial<Parameters<typeof CityTiles>[0]> = {}) => renderToStaticMarkup(<CityTiles groups={one} {...props} {...over} />);

describe("CityTiles", () => {
  it("links each tile by its name, shades it by its events and writes the total only where asked", () => {
    expect(render()).toContain('<a class="app__city-link" href="/areas/north">北町</a>');
    expect(render()).toContain("app__city-tile bu-shade is-level2");
    expect(render()).not.toContain("全体");
    expect(render({ withTotal: true })).toContain("全体 13件");
  });

  it("breaks a label only at the bar", () => {
    expect(render()).toContain(">南<wbr/>ケ谷区</a>");
    expect(css).toMatch(/\.app__city-link \{[^}]*word-break: keep-all;/);
  });

  it("draws one map with a north mark when no group has a heading, keeping four rows so the mark stays clear of the tiles", () => {
    expect(render({ north: "北" })).toContain('<span class="app__city-north" aria-hidden="true">北</span>');
    expect(render()).not.toContain("app__city-maps");
    expect(css.match(/grid-template-rows: repeat\(4, /g)).toHaveLength(2);
  });

  it("draws a map under each heading that has tiles, with the columns and the note it is given, and the second half of the note only when a tile has nothing", () => {
    const zero: TileGroup[] = [{ ...two[0], tiles: [south] }, two[1]];
    const markup = render({ groups: zero, columns: 5, note: "上が北。", noZeroNote: "理由。" });
    expect(markup).toContain('<h3 class="app__city-name"><a href="/areas/a">青市</a></h3>');
    expect(markup).not.toContain("赤市");
    expect(markup).toContain("grid-template-columns:repeat(5, minmax(0, 1fr))");
    expect(markup).toContain('<p class="app__city-note">上が北。理由。</p>');
    expect(render({ groups: two, note: "上が北。", noZeroNote: "理由。" })).toContain('<p class="app__city-note">上が北。</p>');
  });

  it("lists the areas that have no tile under the map, and draws nothing when there is neither", () => {
    const others = [{ slug: "far", href: "/areas/far", name: "遠町", events: 2, total: 5 }];
    expect(render({ groups: [], others })).toBe('<ul class="app__links app__city-more"><li><a href="/areas/far">遠町</a> 催し 2件</li></ul>');
    expect(render({ groups: [] })).toBe("");
  });

  it("tells the tiles apart by their fill without a border, and makes the whole tile the target with the focus ring around it", () => {
    expect(css).not.toContain("border: 1px");
    expect(css).toMatch(/\.app__city-link::after \{[^}]*inset: 0;/);
    expect(css).toMatch(/\.app__city-link:focus-visible::after \{[^}]*outline: 2px solid var\(--color-focus\);/);
  });
});
