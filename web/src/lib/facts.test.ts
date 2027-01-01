import { describe, expect, it } from "vitest";
import eventPage from "../app/(site)/events/[id]/page.tsx?raw";
import { eventFacts, heldDaysNote, occurrenceText, presentFacts, searchDateText } from "./facts";

describe("fact rows on detail pages", () => {
  it("drops rows with no value instead of showing 記載なし, so pages carry only what the source states", () => {
    const rows = [
      { term: "住所", value: "神奈川県横浜市中区" },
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
  const OFFICIAL = "https://www.city.kawasaki.jp/a.html";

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

describe("the date of an event in the text of a search result", () => {
  const NOW = new Date("2027-01-05T09:00:00+09:00");
  const held = (starts_on: string, start_time: string | null = null, end_time: string | null = null, ends_on = starts_on) => ({ starts_on, ends_on, start_time, end_time });
  const ceremony = [held("2027-01-11", "10:30:00", "11:15:00"), held("2027-01-11", "14:30:00", "15:15:00")];

  it("has the hours of every session of the day, since people of half the wards would come to the wrong session of a ceremony if only the first was there", () => {
    expect(searchDateText(ceremony, NOW)).toBe("2027/1/11(月) 10:30〜11:15、14:30〜15:15");
  });

  it("says the same once the first session of the day is over and once the day is, since a search result is read long after it was made", () => {
    for (const time of ["2027-01-11T12:00", "2027-01-12T09:00"]) {
      expect(searchDateText(ceremony, new Date(`${time}:00+09:00`)), time).toBe("2027/1/11(月) 10:30〜11:15、14:30〜15:15");
    }
  });

  it("puts the sessions in the order of the clock and says the same hours once", () => {
    expect(searchDateText([ceremony[1], ceremony[0], ceremony[1]], NOW)).toBe("2027/1/11(月) 10:30〜11:15、14:30〜15:15");
  });

  it("has three sessions at most and the number of the rest, so the place and the fee after it are not pushed out of the result", () => {
    const shows = ["10:00", "11:00", "13:00", "14:00", "15:00"].map((start) => held("2027-01-11", start));
    expect(searchDateText(shows.slice(0, 3), NOW)).toBe("2027/1/11(月) 10:00〜、11:00〜、13:00〜");
    expect(searchDateText(shows, NOW)).toBe("2027/1/11(月) 10:00〜、11:00〜、13:00〜（ほか2回）");
  });

  it("keeps the day on which a session ends when it runs past midnight", () => {
    expect(searchDateText([held("2027-01-11", "18:00", "20:00"), held("2027-01-11", "22:00", "01:00")], NOW)).toBe("2027/1/11(月) 18:00〜20:00、22:00〜1/12(火) 01:00");
  });

  it("has the next day only, as the title does, when the event is held again on other days", () => {
    const weekly = [...ceremony, held("2027-01-18", "10:30:00", "11:15:00")];
    expect(searchDateText(weekly, NOW)).toBe("2027/1/11(月) 10:30〜11:15、14:30〜15:15");
    expect(searchDateText(weekly, new Date("2027-01-12T09:00:00+09:00"))).toBe("2027/1/18(月) 10:30〜11:15");
  });

  it("leaves out a session of the day whose hours are not known instead of guessing them, and keeps the known ones after they are over", () => {
    for (const now of [NOW, new Date("2027-01-11T12:00:00+09:00"), new Date("2027-01-12T09:00:00+09:00")]) {
      expect(searchDateText([ceremony[0], held("2027-01-11")], now)).toBe("2027/1/11(月) 10:30〜11:15");
    }
    expect(searchDateText([held("2027-01-11")], NOW)).toBe("2027/1/11(月)");
  });

  it("does not take a talk on the first day of an exhibition for a session of it", () => {
    const exhibition = held("2027-01-11", "09:30:00", "17:00:00", "2027-01-20");
    expect(searchDateText([exhibition, held("2027-01-11", "14:00:00", "15:00:00")], NOW)).toBe("2027/1/11(月)〜1/20(水)");
  });

  it("says of a single run over several days what the page says, with the hours on a site that shows hours on such a run and without them on one that does not, since both sites share this text", () => {
    const exhibition = held("2027-01-11", "09:30:00", "17:00:00", "2027-01-20");
    expect(searchDateText([exhibition], NOW)).toBe(occurrenceText(exhibition));
  });

  it("is nothing when there is no date", () => {
    expect(searchDateText([], NOW)).toBeNull();
  });

  it("is used for the description of the page and for the one in its structured data, so both say the same", () => {
    expect(eventPage.split("searchDateText(").length - 1).toBe(2);
    expect(eventPage).not.toContain("wholeRun");
  });
});
