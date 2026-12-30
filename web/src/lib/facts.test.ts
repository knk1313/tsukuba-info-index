import { describe, expect, it } from "vitest";
import eventPage from "../app/(site)/events/[id]/page.tsx?raw";
import { eventFacts, heldDaysNote, presentFacts } from "./facts";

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
  const base = { schedules: [], extraCount: 0, place: "", fee: null, feeText: null, audiences: [] };

  it("drops the date, place and fee rows when they are unknown, as other rows are, instead of saying 不明", async () => {
    const { eventFacts } = await import("./facts");
    expect(eventFacts(base)).toEqual([]);
  });

  it("keeps known rows in a fixed order and notes how many more dates there are", async () => {
    const { eventFacts } = await import("./facts");
    const rows = eventFacts({
      schedules: ["2026/12/20(日)", "2026/12/27(日)"],
      extraCount: 3,
      place: "中央公民館",
      fee: "無料",
      feeText: "無料",
      audiences: ["子ども", "親子"],
    });
    expect(rows).toEqual([
      { term: "日時", value: "2026/12/20(日)\n2026/12/27(日)", note: "ほか3回", detail: null },
      { term: "場所", value: "中央公民館", note: null, detail: null },
      { term: "料金", value: "無料", note: null, detail: null },
      { term: "対象", value: "子ども、親子", note: null, detail: null },
    ]);
  });

  it("shows the short fee label on the row and the source fee text once, below it", async () => {
    const { eventFacts } = await import("./facts");
    const [fee] = eventFacts({ ...base, fee: "有料", feeText: "1組600円（材料費、保険代、雑費含む）" });
    expect(fee).toEqual({ term: "料金", value: "有料", note: null, detail: "1組600円（材料費、保険代、雑費含む）" });
  });

  it("shows the source fee text itself when it is not known whether the event is free", async () => {
    const { eventFacts } = await import("./facts");
    const [fee] = eventFacts({ ...base, fee: null, feeText: "無料（材料費は実費）" });
    expect(fee).toEqual({ term: "料金", value: "無料（材料費は実費）", note: null, detail: null });
  });

  it("does not repeat the label when the source fee text starts with it", async () => {
    const { eventFacts } = await import("./facts");
    const [fee] = eventFacts({ ...base, fee: "無料", feeText: "無料（全席自由席・予約不要）" });
    expect(fee.detail).toBe("全席自由席・予約不要");
  });

  it("does not print a second 無料 under the first when the source words it differently, and keeps whom it is for", async () => {
    const { eventFacts } = await import("./facts");
    const detail = (feeText: string) => eventFacts({ ...base, fee: "無料", feeText })[0].detail;
    expect(detail("参加無料")).toBeNull();
    expect(detail("無料！")).toBeNull();
    expect(detail("入場無料（要整理券）")).toBe("要整理券");
    expect(detail("小学生以下無料")).toBe("小学生以下無料");
  });

  it("keeps the line breaks of a long fee text so each ticket type reads on its own line", async () => {
    const { eventFacts } = await import("./facts");
    const feeText = "【前売券】 大人　2,000円\n【当日券】 大人　2,500円";
    const [fee] = eventFacts({ ...base, fee: "有料", feeText });
    expect(fee.detail).toBe(feeText);
  });
});

describe("the note under the date of a programme whose held days are not known", () => {
  const year = { kind: "period", start: "2026-04-01", end: "2027-03-31" } as const;
  const OFFICIAL = "https://www.city.moriya.ibaraki.jp/a.html";

  it("says it may not be held every day, and sends the reader to the official site only when the page links to one", () => {
    expect(heldDaysNote({ schedule: year, officialUrl: OFFICIAL, open: true })).toBe("期間中、毎日開かれるとは限りません。開催日は公式サイトで確かめてください。");
    for (const officialUrl of [null, "", "javascript:alert(1)"]) {
      expect(heldDaysNote({ schedule: year, officialUrl, open: true })).toBe("期間中、毎日開かれるとは限りません。");
    }
  });

  it("is left out for a season-long event, a single day, and an event without a date", () => {
    const others = [{ kind: "period", start: "2026-11-28", end: "2027-02-26" }, { kind: "timed", start: "2026-12-27T10:00:00+09:00" }, null] as const;
    for (const schedule of others) expect(heldDaysNote({ schedule, officialUrl: OFFICIAL, open: true })).toBeNull();
  });

  it("is left out once the programme is over, called off or put off, since there is no day left to check", () => {
    expect(heldDaysNote({ schedule: year, officialUrl: OFFICIAL, open: false })).toBeNull();
    expect(eventPage).toContain('heldDaysNote({ schedule: summary.schedule, officialUrl: event.official_url, open: !ended && summary.status === "scheduled" })');
  });

  it("stands below the date in its own line, and without it the date row stays as it was", () => {
    const base = { schedules: ["2026/4/1(水)〜2027/3/31(水)"], extraCount: 0, place: "", fee: null, feeText: null, audiences: [] };
    expect(eventFacts({ ...base, scheduleNote: "期間中、毎日開かれるとは限りません。" })).toEqual([
      { term: "日時", value: "2026/4/1(水)〜2027/3/31(水)", note: null, detail: "期間中、毎日開かれるとは限りません。" },
    ]);
    expect(eventFacts(base)[0].detail).toBeNull();
  });
});
