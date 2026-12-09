import { describe, expect, it } from "vitest";
import { presentFacts } from "./facts";

describe("fact rows on detail pages", () => {
  it("drops rows with no value instead of showing 記載なし, so pages carry only what the source states", () => {
    const rows = [
      { term: "住所", value: "茨城県つくば市" },
      { term: "休み", value: null },
      { term: "料金", value: undefined },
      { term: "予約", value: "  " },
      { term: "設備", value: "駐車場あり" },
    ];
    expect(presentFacts(rows).map((row) => row.term)).toEqual(["住所", "設備"]);
  });

  it("keeps the order and the other fields of the rows it keeps", () => {
    const rows = [
      { term: "料金", value: "有料", note: "大人500円" },
      { term: "日時", value: "2026/12/20" },
    ];
    expect(presentFacts(rows)).toEqual(rows);
  });

  it("returns nothing when no row has a value, so the page can leave out the whole section", () => {
    expect(presentFacts([{ term: "休み", value: null }])).toEqual([]);
  });
});
