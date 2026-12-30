import { describe, expect, it } from "vitest";
import { cardBands, chartAxis, hoursBands, isOrdinaryDay, openWeek, parseHours, weekWords } from "./open-hours";

const h = (hour: number, minute = 0) => hour * 60 + minute;
const NEW_YEAR = "年末年始（12月29日〜1月3日）";
const DAYS = "日月火水木金土";
const brief = (hours: string | null, closed: string | null) =>
  openWeek(hours, closed)
    ?.map((day, i) => `${DAYS[i]}${day.closed ? "休" : day.slots.map((s) => `${s.from / 60}-${s.to / 60}`).join(",") || "?"}${day.note ? `[${day.note}]` : ""}`)
    .join(" ") ?? null;
const everyDay = (value: string) => [...DAYS].map((d) => d + value).join(" ");

describe("reading an ordinary week from the hours and the closing days", () => {
  it("reads the central library: open the same hours every day but Monday, whatever happens on holidays and special opening days", () => {
    const week = openWeek("9:30〜19:00（特別開館日は9:30〜17:00）", "月曜日（祝日の場合はその翌日）、年末年始、館内整理日、特別整理期間");
    expect(week).toHaveLength(7);
    expect(week?.[1]).toEqual({ slots: [], closed: true, note: null });
    expect(week?.[0]).toEqual({ slots: [{ from: h(9, 30), to: h(19) }], closed: false, note: null });
    expect(week?.slice(2)).toEqual(Array(5).fill(week?.[0]));
  });

  it("reads several slots a day, for turns and for rental periods, keeping the gaps between them", () => {
    expect(brief("9:00〜12:00、13:00〜17:00、18:00〜22:00（貸し出しの区分）", "月曜日（祝日の場合は翌日）、祝日、年末年始（12月28日〜1月4日）")).toBe(
      "日9-12,13-17,18-22 月休 火9-12,13-17,18-22 水9-12,13-17,18-22 木9-12,13-17,18-22 金9-12,13-17,18-22 土9-12,13-17,18-22",
    );
  });

  it("reads 平日 as Monday to Friday and 土日祝 as the weekend, in every spelling the sources use", () => {
    for (const weekend of ["土日祝 ", "土日祝日 ", "土・日曜日と祝日 ", "土曜日・日曜日 ", "土日"]) {
      expect(brief(`平日 10:00〜20:00、${weekend}10:00〜18:00`, "年末年始"), weekend).toBe("日10-18 月10-20 火10-20 水10-20 木10-20 金10-20 土10-18");
    }
  });

  it("shows only the regular hours when later closing depends on a booking that day, since the shorter time always holds", () => {
    for (const note of ["夜間の利用がある日は22:00まで", "夜間は、事前に公民館へ確認すれば22:00まで"]) {
      expect(brief(`9:00〜17:00（${note}）`, `月曜日（祝日の場合は翌日も）、祝日、${NEW_YEAR}、定期清掃日（奇数月の第1月曜日）`), note).toBe(
        "日9-17 月休 火9-17 水9-17 木9-17 金9-17 土9-17",
      );
    }
  });

  it("reads the wordings of the open data too: Japanese clock words, days in brackets after the time, and closing days written after the hours", () => {
    expect(brief("午前9時から 午後5時30分まで", "日曜日・祝日・年末年始等")).toBe("日休 月9-17.5 火9-17.5 水9-17.5 木9-17.5 金9-17.5 土9-17.5");
    expect(brief("10:00〜20:00（月火水木金）。年末年始休", null)).toBe("日? 月10-20 火10-20 水10-20 木10-20 金10-20 土?");
    expect(brief("9:00〜21:00（火水木金土日）。月曜日、祝日（祝日が月曜日の場合は翌火曜日も）、年末年始（12月29日～1月3日）は休館", null)).toBe(
      "日9-21 月休 火9-21 水9-21 木9-21 金9-21 土9-21",
    );
    expect(brief("月曜日〜金曜日 9:15〜12:00/13:00〜15:15", null)).toBe("日? 月9.25-12,13-15.25 火9.25-12,13-15.25 水9.25-12,13-15.25 木9.25-12,13-15.25 金9.25-12,13-15.25 土?");
    expect(brief("月〜日曜日 8:30〜17:00", null)).toBe(everyDay("8.5-17"));
  });

  it("leaves a day that neither text names as not stated, never as open or closed", () => {
    const saturday = openWeek("平日 9:00〜17:00", "祝日")?.[6];
    expect(saturday).toEqual({ slots: [], closed: false, note: null });
  });
});

describe("closing days that are not every week", () => {
  it("never closes every Monday for a closing on the 2nd and 4th one: the day stays open with the exception in words", () => {
    const week = openWeek("9:00〜12:50、13:00〜16:50、17:00〜18:50（入れ替え制）", "第2・第4月曜日（祝日のときは次の平日）、12月31日〜1月3日、特別整理期間");
    expect(week?.[1]).toMatchObject({ closed: false, note: "第2・4は休み" });
    expect(week?.[1].slots).toHaveLength(3);
    expect(week?.filter((day) => day.note)).toHaveLength(1);
    expect(openWeek("9:00〜17:00", "毎月第2水曜日、年末年始。")?.[3]).toMatchObject({ closed: false, note: "第2は休み" });
  });

  it("reads the weeks of a day in ascending order, each once, however the source lists them", () => {
    for (const closed of ["第2・第4月曜日、第3月曜日", "第4月曜日、第2・第3月曜日", "第2・第3・第4月曜日、館内整理日（毎月第3月曜日）"]) {
      expect(openWeek("9:00〜17:00", closed)?.[1], closed).toMatchObject({ closed: false, note: "第2・3・4は休み" });
    }
  });

  it("names the weeks of an upkeep day held every month on the same weekday, since that day is not plainly open", () => {
    expect(openWeek("9:00〜17:00", "月曜日、館内整理日（毎月第4木曜日）、年末年始")?.[4]).toMatchObject({ closed: false, note: "第4は休み" });
    expect(openWeek("9:00〜17:00", "年末年始、点検清掃日（毎月第3水曜日）")?.[3]).toMatchObject({ closed: false, note: "第3は休み" });
  });

  it("adds nothing for an upkeep day on a weekday that is closed every week, in whichever order the two are listed", () => {
    for (const months of ["毎月", "奇数月の", "偶数月の"]) {
      for (const closed of [`月曜日、定期清掃日（${months}第1月曜日）`, `定期清掃日（${months}第1月曜日）、月曜日`]) {
        expect(openWeek("9:00〜17:00", closed)?.[1], closed).toEqual({ slots: [], closed: true, note: null });
      }
    }
  });

  it("gives null for an upkeep day in odd or even months only on a day otherwise open, since the picture has no months and 第1は休み would be wrong in half of them", () => {
    for (const closed of ["月曜日、定期清掃日（奇数月の第1火曜日）", "定期清掃日（偶数月第2水曜日）、年末年始"]) expect(openWeek("9:00〜17:00", closed), closed).toBeNull();
  });

  it("gives null for an upkeep day on a weekday that is closed but for some weeks, since the two may contradict each other", () => {
    expect(openWeek("9:00〜17:00", "月曜日（第1月曜日を除く）、館内整理日（毎月第1月曜日）")).toBeNull();
  });

  it("closes the day but names the exception when only the 1st one is open", () => {
    for (const closed of ["月曜日（第1月曜日・祝日を除く）、年末年始、特別整理日", "月曜日（第1月曜日と祝日を除く）、年末年始"]) {
      expect(openWeek("平日 10:00〜20:00、土日祝日 10:00〜18:00（1回3時間、空いていれば延長できる）", closed)?.[1], closed).toEqual({
        slots: [],
        closed: true,
        note: "第1を除く",
      });
    }
  });

  it("treats closings on holidays, around New Year and for upkeep as outside the ordinary week", () => {
    for (const closed of ["年末年始、臨時休館日", "祝日、12月29日〜1月3日", "12月31日、1月1日", "1月1日〜3日、特別館内整理期間", "祝日の翌日（土・日曜日に当たる場合は開館）、年末年始、展示替えなどの臨時休館日", "年末・年始、月末整理休館日、芝生の養生の日"]) {
      expect(brief("9:00〜21:00", closed), closed).toBe(everyDay("9-21"));
    }
  });
});

describe("dates that happen once", () => {
  it("keep the ordinary week, since a closing on one day or a few days within a month says nothing about the other weeks", () => {
    for (const closed of ["年末年始（12月29日〜1月3日）、1月18日、臨時休館日", "12月29日〜1月3日、2月11日", "年末年始（12月29日〜1月4日）、1月18日〜22日"]) {
      expect(brief("9:00〜21:00", closed), closed).toBe(everyDay("9-21"));
    }
  });

  it("keep the band when a note says the place shuts early on some days around New Year, alone or after another known note", () => {
    for (const note of ["1月1日・2日は19:00まで", "12月31日は17:00まで", "入れ替え制。1月1日・2日は19:00まで"]) {
      expect(hoursBands(`10:00〜20:00（${note}）`), note).toEqual(hoursBands("10:00〜20:00"));
    }
  });

  it("take the band away when the early closing is at another time of the year or stands beside words nobody knows, since today could then be marked wrongly", () => {
    for (const note of ["7月1日は19:00まで", "入れ替え制。予約が要る日は19:00まで"]) expect(hoursBands(`10:00〜20:00（${note}）`), note).toBeNull();
  });
});

describe("texts whose ordinary week is not certain give no picture", () => {
  it("gives null when the hours differ by membership, floor, room, building use, season or school holidays", () => {
    for (const hours of [
      "平日 9:30〜18:00（会員登録をすると平日・土日 8:00〜21:00）",
      "一時利用 7:00〜24:00、フルタイム会員 24時間",
      "一時利用 平日11:00〜21:00、定期会員 24時間",
      "9:00〜17:00（開館日の土日祝日と、学校休業期間の平日）",
      "土日祝日と学校の長期休暇期間 10:00〜20:00",
      "1階 9:30〜13:00、13:30〜19:30。2階 9:30〜13:00、13:30〜17:00（入れ替え制）",
      "キッズスペース・オープンスペース 8:30〜22:00、会議室 9:00〜22:00",
      "9:00〜16:00（貸館は9:00〜21:00）",
      "9:00〜22:00（使用の申請がない場合は17:00に閉館）",
      "月曜日〜金曜日 8:30〜18:00（学校休業日は8:00から。臨時休業日を除く）、土曜日・日曜日 9:00〜17:00",
      "月曜日〜金曜日 8:30〜18:00、第2土曜日 8:30〜12:00",
      "9:00〜17:00（5〜8月は19:00まで）",
      "4〜10月 8:00〜18:00、11〜3月 8:00〜16:00",
      "7月1日〜8月31日 9:30〜11:30、13:00〜15:00",
      "日の出〜17:00",
      "7・8月",
      "9:00〜21:00（2月28日まで一部を休館）",
    ]) {
      expect(parseHours(hours), hours).toBeNull();
      expect(openWeek(hours, "年末年始"), hours).toBeNull();
    }
  });

  it("gives null when the closing days hold anything it does not know, since the week could then be wrong", () => {
    for (const closed of [
      "休館日、催しで使う日",
      "年末年始、休館日",
      "学校休業期間を除く平日、図書館の休館日",
      "土曜日、日曜日、祝日、年末年始（貸館は祝日と年末年始）",
      "火曜日（祝日の場合は開園。夏休みの期間は火曜日も開園し、日程は公式サイトで確認）、年末年始",
      "12月1日〜2月末日",
      "年末年始（12月28日〜1月4日）、2月",
      "2025年8月25日〜2027年1月31日は大規模改修工事のため休館。第1月曜日、年末年始",
      "12月31日、1月1日（ほかの休みは、つくばウェルネスパークの受付に確認）",
      "月曜日（第1火曜日を除く）",
      "不定休",
    ]) {
      expect(openWeek("9:00〜17:00", closed), closed).toBeNull();
    }
  });

  it("gives null when a day in brackets follows several slots, since it may belong to the last one or to all of them", () => {
    for (const hours of ["9:00〜17:00、18:00〜21:00（金曜日）", "9:00〜17:00、17:00〜21:00（土日祝）", "9:00〜12:00、13:00〜17:00（火水木金土日）", "9:00〜17:00（平日）、18:00〜21:00"]) {
      expect(parseHours(hours), hours).toBeNull();
      expect(hoursBands(hours), hours).toBeNull();
    }
    expect(parseHours("18:00〜21:00（金曜日）")?.map((slots) => slots.length)).toEqual([0, 0, 0, 0, 0, 1, 0]);
  });

  it("gives null when ・ joins the nth of one weekday to another weekday, since the nth may count for both", () => {
    for (const closed of ["毎月第1月曜日・火曜日", "第1月曜日・火曜日（祝日の場合は翌日）、年末年始"]) expect(openWeek("9:00〜17:00", closed), closed).toBeNull();
    expect(brief("9:00〜17:00", "第1月曜日・第3火曜日・祝日")).toBe("日9-17 月9-17[第1は休み] 火9-17[第3は休み] 水9-17 木9-17 金9-17 土9-17");
  });

  it("gives null when no day is left open, since a place that never opens is a misreading", () => {
    expect(openWeek("9:00〜17:00", "月〜日")).toBeNull();
    expect(openWeek("平日 9:00〜17:00", "月〜金曜日")).toBeNull();
  });

  it("gives null when the closing days are missing and the hours name no day, since open every day would be a guess", () => {
    for (const closed of [null, "", "  "]) expect(openWeek("9:00〜22:00", closed)).toBeNull();
    expect(openWeek(null, "月曜日")).toBeNull();
    expect(openWeek("", "月曜日")).toBeNull();
  });

  it("gives null for a day named both open and closed, and for a day with two sets of hours", () => {
    expect(openWeek("月〜日曜日 9:00〜17:00", "日曜日")).toBeNull();
    expect(openWeek("平日 9:00〜17:00、月曜日 9:00〜12:00", "年末年始")).toBeNull();
  });

  it("gives null for times that cannot be read as one day: backwards, overlapping, past 24:00, or 12 o'clock with 午前 or 午後, which sources use both ways", () => {
    for (const hours of ["17:00〜9:00", "9:00〜12:00、11:00〜17:00", "10:00〜25:00", "9:70〜12:00", "午前9時から午後12時30分まで", "9:00", "24時間"]) expect(parseHours(hours), hours).toBeNull();
    expect(parseHours("7:00〜24:00")?.[0]).toEqual([{ from: h(7), to: h(24) }]);
  });
});

describe("the axis", () => {
  it("covers all hours of the week in whole steps of three hours", () => {
    expect(chartAxis(openWeek("9:30〜19:00", "月曜日") ?? [])).toEqual({ from: 9, to: 21, ticks: [9, 12, 15, 18, 21] });
    expect(chartAxis(openWeek("8:45〜16:30", "土曜日、日曜日") ?? [])).toEqual({ from: 6, to: 18, ticks: [6, 9, 12, 15, 18] });
  });
});

describe("bands for comparing places in a list", () => {
  it("gives one unnamed band when every day has the same hours, without claiming which days are open", () => {
    expect(hoursBands("9:00〜22:00")).toEqual([{ label: null, slots: [{ from: h(9), to: h(22) }] }]);
  });

  it("gives one empty band to a place that is closed today, so its card keeps the shape of the others and shows no open hours", () => {
    expect(cardBands("1月3日まで休み", "8:30〜21:00")).toEqual([{ label: null, slots: [] }]);
    expect(cardBands("1月3日まで休み", "平日 10:00〜20:00、土日祝日 10:00〜18:00")).toEqual([{ label: null, slots: [] }]);
  });

  it("gives a closed place no band when its usual hours have none either, so its card is the same height closed and open", () => {
    expect(cardBands("1月3日まで休み", "一時利用 7:00〜24:00、会員 24時間")).toBeNull();
  });

  it("gives the bands of the hours themselves when the place is not closed", () => {
    expect(cardBands("8:30〜21:00", undefined)).toEqual(hoursBands("8:30〜21:00"));
  });

  it("gives a named band for each set of days when the hours differ", () => {
    expect(hoursBands("平日 10:00〜20:00、土日祝日 10:00〜18:00")?.map((b) => b.label)).toEqual(["平日", "土日"]);
    expect(hoursBands("平日 10:00〜20:00")?.map((b) => b.label)).toEqual(["平日"]);
    expect(hoursBands("9:00〜21:00（火水木金土日）")?.map((b) => b.label)).toEqual(["火〜日"]);
    expect(hoursBands("土曜日 9:00〜12:00")?.map((b) => b.label)).toEqual(["土"]);
  });

  it("gives nothing when a set of days is too long to name in the narrow label column that keeps the axes of all cards in line", () => {
    expect(hoursBands("月・水・金 9:00〜17:00")).toBeNull();
  });

  it("gives nothing for hours it cannot read or that start before the axis, 6:00", () => {
    for (const hours of [null, undefined, "", "一時利用 7:00〜24:00、フルタイム会員 24時間", "5:00〜22:00"]) expect(hoursBands(hours), String(hours)).toBeNull();
  });
});

describe("the week in words", () => {
  it("says the same as the picture, joining days that are alike", () => {
    const words = (hours: string, closed: string | null) => weekWords(openWeek(hours, closed) ?? []);
    expect(words("9:30〜19:00", "月曜日")).toBe("火〜日曜日は9:30〜19:00。月曜日は休み。");
    expect(words("9:00〜12:00、13:00〜17:00", "第2・第4月曜日")).toBe("火〜日曜日は9:00〜12:00、13:00〜17:00。月曜日は9:00〜12:00、13:00〜17:00（第2・4は休み）。");
    expect(words("9:00〜21:00", "年末年始")).toBe("月〜日曜日は9:00〜21:00。");
    expect(words("平日 9:00〜17:00", null)).toBe("月〜金曜日は9:00〜17:00。土・日曜日は記載なし。");
    expect(words("9:00〜21:00", "月曜日（第1月曜日を除く）")).toBe("火〜日曜日は9:00〜21:00。月曜日は休み（第1を除く）。");
  });
});

describe("days on which marking today would mislead", () => {
  it("skips holidays, the day after one, and 28 December to 5 January, when places often break their ordinary week", () => {
    for (const day of ["2027-01-11", "2027-01-12", "2026-12-28", "2026-12-31", "2027-01-01", "2027-01-05", "2027-05-06"]) expect(isOrdinaryDay(day), day).toBe(false);
    for (const day of ["2026-12-27", "2027-01-06", "2027-01-13", "2027-01-18"]) expect(isOrdinaryDay(day), day).toBe(true);
  });
});
