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

describe("event fact rows", () => {
  it("drops the date, place and fee rows when they are unknown, as other rows are, instead of saying 不明", async () => {
    const { eventFacts } = await import("./facts");
    const rows = eventFacts({ schedules: [], extraCount: 0, place: "", fee: null, feeNote: null, audiences: [] });
    expect(rows).toEqual([]);
  });

  it("keeps known rows in a fixed order and notes how many more dates there are", async () => {
    const { eventFacts } = await import("./facts");
    const rows = eventFacts({
      schedules: ["2026/12/20(日)", "2026/12/27(日)"],
      extraCount: 3,
      place: "中央公民館",
      fee: "無料",
      feeNote: "無料",
      audiences: ["子ども", "親子"],
    });
    expect(rows).toEqual([
      { term: "日時", value: "2026/12/20(日)\n2026/12/27(日)", note: "ほか3回" },
      { term: "場所", value: "中央公民館", note: null },
      { term: "料金", value: "無料", note: null },
      { term: "対象", value: "子ども、親子", note: null },
    ]);
  });

  it("keeps the original fee text as a note only when it adds something to the fee label", async () => {
    const { eventFacts } = await import("./facts");
    const [fee] = eventFacts({ schedules: [], extraCount: 0, place: "", fee: "有料 ¥500", feeNote: "大人500円、子ども無料", audiences: [] });
    expect(fee).toEqual({ term: "料金", value: "有料 ¥500", note: "大人500円、子ども無料" });
  });
});
