import { describe, expect, it } from "vitest";
import { facilityCities, facilityKindNames, type FacilityRow } from "./facilities";

const tsukuba = { slug: "tsukuba", name: "つくば市", sort_order: 10 };
const moriya = { slug: "moriya", name: "守谷市", sort_order: 50 };
const library = { slug: "library", name: "図書館", sort_order: 10 };
const childcare = { slug: "childcare", name: "児童館・子育て支援", sort_order: 45 };
const row = (name: string, cities: FacilityRow["cities"] = tsukuba, categories: FacilityRow["categories"] = library): FacilityRow => ({ public_id: name, name, cities, categories });

const outline = (rows: FacilityRow[]) =>
  facilityCities(rows).map((city) => [city.name, city.count, ...city.kinds.map((kind) => `${kind.name}：${kind.facilities.map(({ name }) => name).join("・")}`)]);

describe("facilityCities", () => {
  it("puts the cities and, inside each, the categories in the order the rest of the site has them, whatever order the rows come in", () => {
    const rows = [row("d", moriya, childcare), row("c", tsukuba, childcare), row("b", moriya), row("a")];
    expect(outline(rows)).toEqual([
      ["つくば市", 2, "図書館：a", "児童館・子育て支援：c"],
      ["守谷市", 2, "図書館：b", "児童館・子育て支援：d"],
    ]);
  });

  it("sorts the facilities of one category by name in Japanese order, as the park map does", () => {
    expect(outline([row("ウ"), row("あ"), row("い")])).toEqual([["つくば市", 3, "図書館：あ・い・ウ"]]);
  });

  it("keeps a facility whose city or category is not known, last and under そのほか, since the page promises every facility", () => {
    expect(outline([row("x", null), row("y", tsukuba, null), row("z", moriya)])).toEqual([
      ["つくば市", 1, "そのほか：y"],
      ["守谷市", 1, "図書館：z"],
      ["そのほか", 1, "図書館：x"],
    ]);
  });

  it("gives every city a slug of its own to jump to, also そのほか", () => {
    expect(facilityCities([row("x", null), row("a"), row("z", moriya)]).map(({ slug }) => slug)).toEqual(["tsukuba", "moriya", "_other"]);
  });

  it("keeps the site's own category その他の公共施設, whose slug is other, apart from the facilities without a category, whichever comes first", () => {
    const own = { slug: "other", name: "その他の公共施設", sort_order: 90 };
    const rows = [row("y", tsukuba, null), row("x", tsukuba, own)];
    for (const order of [rows, rows.toReversed()]) {
      expect(outline(order)).toEqual([["つくば市", 2, "その他の公共施設：x", "そのほか：y"]]);
      expect(facilityKindNames(order)).toEqual(["その他の公共施設"]);
    }
  });

  it("leaves out cities and categories without a facility, and is empty when there is none at all", () => {
    expect(facilityCities([])).toEqual([]);
  });
});

describe("facilityKindNames", () => {
  it("names each category once, in the order of the site and not of the first city that has it, and never そのほか", () => {
    expect(facilityKindNames([row("a", tsukuba, childcare), row("b", moriya), row("c", moriya, childcare), row("d", tsukuba, null)])).toEqual(["図書館", "児童館・子育て支援"]);
  });
});
