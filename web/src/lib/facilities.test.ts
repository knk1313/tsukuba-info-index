import { describe, expect, it } from "vitest";
import { facilityCities, facilityKindNames, type FacilityRow } from "./facilities";

const naka = { slug: "yokohama-naka", name: "横浜市中区", sort_order: 10 };
const nakahara = { slug: "kawasaki-nakahara", name: "川崎市中原区", sort_order: 50 };
const library = { slug: "library", name: "図書館", sort_order: 10 };
const childcare = { slug: "childcare", name: "児童館・子育て支援", sort_order: 45 };
const row = (name: string, cities: FacilityRow["cities"] = naka, categories: FacilityRow["categories"] = library): FacilityRow => ({ public_id: name, name, cities, categories });

const outline = (rows: FacilityRow[]) =>
  facilityCities(rows).map((city) => [city.name, city.count, ...city.kinds.map((kind) => `${kind.name}：${kind.facilities.map(({ name }) => name).join("・")}`)]);

describe("facilityCities", () => {
  it("puts the cities and, inside each, the categories in the order the rest of the site has them, whatever order the rows come in", () => {
    const rows = [row("d", nakahara, childcare), row("c", naka, childcare), row("b", nakahara), row("a")];
    expect(outline(rows)).toEqual([
      ["横浜市中区", 2, "図書館：a", "児童館・子育て支援：c"],
      ["川崎市中原区", 2, "図書館：b", "児童館・子育て支援：d"],
    ]);
  });

  it("sorts the facilities of one category by name in Japanese order, as the park map does", () => {
    expect(outline([row("ウ"), row("あ"), row("い")])).toEqual([["横浜市中区", 3, "図書館：あ・い・ウ"]]);
  });

  it("keeps a facility whose city or category is not known, last and under そのほか, since the page promises every facility", () => {
    expect(outline([row("x", null), row("y", naka, null), row("z", nakahara)])).toEqual([
      ["横浜市中区", 1, "そのほか：y"],
      ["川崎市中原区", 1, "図書館：z"],
      ["そのほか", 1, "図書館：x"],
    ]);
  });

  it("gives every city a slug of its own to jump to, also そのほか", () => {
    expect(facilityCities([row("x", null), row("a"), row("z", nakahara)]).map(({ slug }) => slug)).toEqual(["yokohama-naka", "kawasaki-nakahara", "_other"]);
  });

  it("keeps the site's own category その他の公共施設, whose slug is other, apart from the facilities without a category, whichever comes first", () => {
    const own = { slug: "other", name: "その他の公共施設", sort_order: 90 };
    const rows = [row("y", naka, null), row("x", naka, own)];
    for (const order of [rows, rows.toReversed()]) {
      expect(outline(order)).toEqual([["横浜市中区", 2, "その他の公共施設：x", "そのほか：y"]]);
      expect(facilityKindNames(order)).toEqual(["その他の公共施設"]);
    }
  });

  it("leaves out cities and categories without a facility, and is empty when there is none at all", () => {
    expect(facilityCities([])).toEqual([]);
  });
});

describe("facilityKindNames", () => {
  it("names each category once, in the order of the site and not of the first city that has it, and never そのほか", () => {
    expect(facilityKindNames([row("a", naka, childcare), row("b", nakahara), row("c", nakahara, childcare), row("d", naka, null)])).toEqual(["図書館", "児童館・子育て支援"]);
  });
});
