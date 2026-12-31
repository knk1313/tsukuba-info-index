import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import css from "./ParkFinder.css?raw";
import { NearestList, ParkCount, ParkFilters, ParkItems, PositionNote } from "./ParkFinder";
import finder from "./ParkFinder.tsx?raw";

const html = renderToStaticMarkup;
const park = (id: string) => ({ id, name: `公園${id}`, href: `/spots/${id}`, features: [] });
const near = (count: number) => Array.from({ length: count }, (_, i) => ({ ...park(String(i)), distance: "約100m" }));

describe("parts of the park list", () => {
  it("shows filters as switches that say whether they are on, in one group alone or beside the menus", () => {
    const filters = (selects?: string) => html(<ParkFilters features={["playground", "free"]} pressed={["free"]} onChange={() => {}} selects={selects} />);
    expect([...filters().matchAll(/aria-pressed="(true|false)"/g)].map((m) => m[1])).toEqual(["false", "true"]);
    expect(filters()).toContain('<div class="app__park-filters" role="group" aria-label="設備と料金">');
    expect(filters("x")).toContain('<div class="app__park-toggles" role="group" aria-label="設備と料金">');
    expect(filters("x")).toContain('<div class="app__park-selects">x</div>');
  });

  it("are hidden where scripts are off, since they do nothing there and the list is whole", () => {
    expect(css).toMatch(/@media \(scripting: none\) \{\s*\.app__park-filters \{\s*display: none;/);
  });

  it("says the number aloud when it changes, and how many have no pin", () => {
    expect(html(<ParkCount total={3} unplaced={1} />)).toBe('<p class="app__park-count" role="status">3件<span>（1件は地図に印なし）</span></p>');
    expect(html(<ParkCount total={1} unplaced={0} />)).toContain("1件</p>");
  });

  it("shows nothing for a park of which nothing is known", () => {
    expect(html(<ParkItems parks={[park("a")]} />)).not.toContain("app__park-features");
  });

  it("gives the name of a park the height of its lines and some room below, so a name in two lines does not run into 遊具 and 駐車場", () => {
    const link = css.match(/\.app__park-list > li > a \{([^}]*)\}/)?.[1];
    expect(link).toContain("min-height: 44px;");
    expect(link).toContain("padding-block: 10px;");
  });

  it("shows twenty nearby parks at first and says on the button how many are left", () => {
    expect(html(<NearestList from="中央駅" parks={near(20)} />)).not.toContain("<button");
    const markup = html(<NearestList from="中央駅" parks={near(21)} />);
    expect(markup.match(/<li>/g)).toHaveLength(20);
    expect(markup).toContain("中央駅から近い順（21件）");
    expect(markup).toContain("もっと見る（残り1件）");
  });

  it("moves the focus to the first park that a press added, since the button may be gone", () => {
    expect(finder).toContain('list.current?.children[shown]?.querySelector("a")?.focus();');
  });

  it("credits the ministry's data only for what is on the page", () => {
    expect(html(<PositionNote placed={false} approximate />)).toBe("");
    expect(html(<PositionNote placed approximate={false} />)).not.toContain("国土交通省");
    expect(html(<PositionNote placed approximate />)).toContain("街区レベル位置参照情報");
    expect(html(<PositionNote placed approximate={false} station />)).toContain("鉄道データ");
  });
});
