import { describe, expect, it } from "vitest";
import { SEASON_GUIDES } from ".";
import { bloomBand, readThirds } from "./thirds";

const at = (day: string) => new Date(`${day}T12:00:00+09:00`);
const row = (when: string, label = "桜") => ({ label, when, where: "公園" });
const sakura = SEASON_GUIDES.find((guide) => guide.slug === "sakura")!;
const order = sakura.tables.find((table) => table.first)!;

describe("reading a time written in thirds of a month", () => {
  it.each([
    ["2月下旬〜3月中旬", 5, 7],
    ["4月上旬〜中旬", 9, 10],
    ["4月中旬", 10, 10],
    ["1月上旬〜12月下旬", 0, 35],
  ])("reads %s, both ends included", (text, from, to) => {
    expect(readThirds(text)).toEqual({ from, to });
  });

  it.each(["2/19", "3月", "3月下旬ごろ", "満開は4月上旬", "4月上旬〜3月下旬", "12月下旬〜1月上旬", "13月上旬", "0月上旬", ""])(
    "does not guess at %j, whose place on the scale the words do not settle",
    (text) => {
      expect(readThirds(text)).toBeNull();
    },
  );
});

describe("the band of a bloom table", () => {
  it("draws the order in which cherries bloom, from late February through late April", () => {
    const band = bloomBand(order.rows, at("2026-12-28"))!;
    expect(band.months).toEqual([
      { month: 2, thirds: ["下"] },
      { month: 3, thirds: ["上", "中", "下"] },
      { month: 4, thirds: ["上", "中", "下"] },
    ]);
    expect(band.count).toBe(7);
  });

  it("puts each band exactly where the words of its row say, so the two cannot drift apart", () => {
    const { months, rows } = bloomBand(order.rows, at("2026-12-28"))!;
    const scale = months.flatMap(({ month, thirds }) => thirds.map((third) => `${month}月${third}旬`));
    expect(rows).toHaveLength(order.rows.length);
    for (const { label, when, start, length } of rows) {
      const [from, to = from] = when.split("〜");
      expect(scale[start], label).toBe(from);
      expect(scale[start + length - 1], label).toBe(to);
    }
  });

  it("is not drawn for a table of dated records, such as that of the plum park, or for no rows, so those stay a table", () => {
    const ume = SEASON_GUIDES.find((guide) => guide.slug === "ume")!;
    for (const table of ume.tables) expect(bloomBand(table.rows, at("2027-02-20"))).toBeNull();
    expect(bloomBand([row("4月上旬"), row("4/10")], at("2027-02-20"))).toBeNull();
    expect(bloomBand([], at("2027-02-20"))).toBeNull();
  });

  it("ends its scale with the month of the last bloom, even for a single row", () => {
    expect(bloomBand([row("4月中旬")], at("2027-02-20"))!.months).toEqual([{ month: 4, thirds: ["中", "下"] }]);
  });
});

describe("today on the band", () => {
  const today = (day: string) => bloomBand(order.rows, at(day))!.today;

  it("is shown only inside the scale, by the date in Japan", () => {
    expect(today("2026-12-28")).toBeNull();
    expect(today("2027-02-20")).toBeNull();
    expect(today("2027-02-21")).toBe(0);
    expect(today("2027-04-30")).toBeLessThan(7);
    expect(today("2027-05-01")).toBeNull();
    expect(bloomBand(order.rows, new Date("2027-02-20T15:00:00Z"))!.today).toBe(0);
  });

  it("moves through each third by the days it has, since the last has eight to eleven", () => {
    expect(today("2027-03-01")).toBe(1);
    expect(today("2027-03-06")).toBe(1.5);
    expect(today("2027-03-21")).toBe(3);
    expect(today("2027-02-25")).toBe(0.5);
    expect(today("2027-04-01")).toBe(4);
  });

  it("marks the rows whose time it is", () => {
    const on = (day: string) => bloomBand(order.rows, at(day))!.rows.filter((r) => r.on).map((r) => r.label);
    expect(on("2027-03-10")).toEqual(["河津桜"]);
    expect(on("2027-03-25")).toEqual(["枝垂れ桜", "ソメイヨシノ", "山桜"]);
    expect(on("2027-04-20")).toEqual(["山桜", "八重桜"]);
    expect(on("2027-04-21")).toEqual([]);
  });
});
