import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import repository from "./repository.ts?raw";
import { closureNow, withClosures } from "./closures";

const LIBRARY = "2025年8月25日〜2027年1月31日は大規模改修工事のため休館。第1月曜日、年末年始";
const GYM = "2026年10月1日〜2027年1月4日は空調設備設置工事のためアリーナを使用停止。第1・第3月曜日";
const ROOMS = "2027年1月5日〜2027年1月30日はLED照明化工事のためアリーナ（1月7日〜30日）、会議室（1月5日〜30日）を使用停止。第1・第3月曜日";
const SEVERAL = "2027年1月1日〜2027年3月31日は空調設備設置工事のためアリーナ、柔剣道場、更衣室、館内のトイレを使用停止。月曜日";

interface Checked {
  closure?: { starts_on: string; ends_on: string; note: string };
}

const CHECKED_HOURS = new URL("../../../../pipeline/src/tsukuba_pipeline/adapters/sports_hours.json", import.meta.url);

function functionBody(name: string): string {
  const start = repository.search(new RegExp(`async function ${name}[(<]`));
  expect(start, name).toBeGreaterThan(-1);
  return repository.slice(start, repository.indexOf("\n}\n", start));
}

describe("the hours on a card of a place under a long closure", () => {
  it("say until when the whole place is closed, in place of hours at which nobody can enter", () => {
    expect(closureNow(LIBRARY, "9:00〜19:00", "2026-12-28")).toBe("1月31日まで休館");
    expect(closureNow("2026年12月1日〜2027年3月31日は照明のLED化工事のため使用停止。年末年始", "8:30〜21:00", "2026-12-28")).toBe("3月31日まで使用停止");
  });

  it("keep the hours when only a part is closed, since the rest is open, and put that part after them", () => {
    expect(closureNow(GYM, "9:00〜22:00", "2026-12-28")).toBe("9:00〜22:00（1月4日までアリーナを使用停止）");
    expect(closureNow(GYM, null, "2026-12-28")).toBe("1月4日までアリーナを使用停止");
  });

  it("name only the first of several closed parts, since a card has one line and the page of the place names them all", () => {
    expect(closureNow(SEVERAL, "9:00〜22:00", "2027-01-01")).toBe("9:00〜22:00（3月31日までアリーナなどを使用停止）");
  });

  it("name no part when each has its own dates, because the one date on the card would be wrong for some", () => {
    expect(closureNow(ROOMS, "9:00〜22:00", "2027-01-05")).toBe("9:00〜22:00（1月30日まで一部を使用停止）");
  });

  it("count the first and the last day as closed, and leave the hours alone the day before and the day after", () => {
    const on = (day: string) => closureNow("2027年1月1日〜2027年1月31日は工事のため休館。月曜日", "9:00〜19:00", day);
    expect(on("2026-12-31")).toBeNull();
    expect(on("2027-01-01")).toBe("1月31日まで休館");
    expect(on("2027-01-31")).toBe("1月31日まで休館");
    expect(on("2027-02-01")).toBeNull();
  });

  it("add the year when the day without it would be read as an earlier one", () => {
    expect(closureNow("2026年1月1日〜2028年1月31日は工事のため休館。月曜日", null, "2026-12-28")).toBe("2028年1月31日まで休館");
    expect(closureNow("2026年1月1日〜2027年12月28日は工事のため休館。月曜日", null, "2026-12-28")).toBe("2027年12月28日まで休館");
    expect(closureNow("2026年1月1日〜2027年12月27日は工事のため休館。月曜日", null, "2026-12-28")).toBe("12月27日まで休館");
  });

  it("read the part after the last reason, however the reason is worded, so an open gym is never shown as wholly closed", () => {
    for (const reason of ["工事のため、", "耐震補強のための工事のため", "設備を更新するため", ""]) {
      const text = `2026年10月1日〜2027年1月4日は${reason}アリーナを使用停止。月曜日`;
      expect(closureNow(text, "9:00〜22:00", "2026-12-28"), reason).toBe("9:00〜22:00（1月4日までアリーナを使用停止）");
    }
  });

  it("do not change for the usual closing days, or for a notice worded in a way this does not know", () => {
    for (const text of [null, "", "月曜日、年末年始（12月29日〜1月3日）", "2027年1月5日は臨時休館", "2025年8月25日〜2027年1月31日は時間を短縮"]) {
      expect(closureNow(text, "9:00〜19:00", "2026-12-28"), String(text)).toBeNull();
    }
  });

  it("understand every long closure that the import writes, on its first day", () => {
    const checked = JSON.parse(readFileSync(CHECKED_HOURS, "utf8")) as Record<string, Checked[]>;
    const closures = Object.values(checked).flat().flatMap(({ closure }) => closure ?? []);
    expect(closures.length).toBeGreaterThan(0);
    const day = (iso: string) => iso.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, "$1年$2月$3日");
    for (const { starts_on, ends_on, note } of closures) {
      const text = `${day(starts_on)}〜${day(ends_on)}は${note}。月曜日`;
      expect(closureNow(text, null, starts_on), text).toMatch(/日まで.*(休館|使用停止)$/);
    }
  });
});

describe("the hours on a card of a place on its dated closing days, such as those around New Year", () => {
  const PLAZA = "祝日、12月29日〜1月3日";

  it("say until when it is closed, in place of hours at which nobody can enter that day", () => {
    expect(closureNow(PLAZA, "9:00〜21:00", "2026-12-29")).toBe("1月3日まで休み");
    expect(closureNow("月曜日（祝日の場合はその翌日）、年末年始（12月28日〜1月4日）", "9:00〜22:00", "2027-01-02")).toBe("1月4日まで休み");
  });

  it("count the first and the last day as closed every year, and leave the hours alone the day before and the day after", () => {
    for (const [day, words] of [
      ["2026-12-28", null],
      ["2026-12-29", "1月3日まで休み"],
      ["2027-01-03", "1月3日まで休み"],
      ["2027-01-04", null],
      ["2027-12-31", "1月3日まで休み"],
    ]) {
      expect(closureNow(PLAZA, "9:00〜21:00", String(day)), String(day)).toBe(words);
    }
  });

  it("read every spelling of the dates that the sources use", () => {
    for (const text of [
      "年末年始（12月29日～1月3日）",
      "年末・年始（12月29日から翌年1月3日まで）",
      "年末年始（12月29日から翌年の1月3日まで）",
      "年末年始（12/29～1/3）は休館",
      "12月29日〜1月3日は休み",
      "毎週火曜日。12月29日〜1月3日、臨時休館日",
    ]) {
      expect(closureNow(text, null, "2026-12-30"), text).toBe("1月3日まで休み");
    }
    expect(closureNow("第2月曜日（祝日のときは翌日）、1月1日〜3日、特別館内整理期間", null, "2027-01-01")).toBe("1月3日まで休み");
  });

  it("join single days that follow each other, and closing days that touch, into one closure", () => {
    const pool = "第1水曜日（祝日の場合は翌週の水曜日）、12月31日、1月1日。大会などで使えない日もある（公式サイトで確認）";
    expect(closureNow(pool, "9:00〜21:00", "2026-12-31")).toBe("1月1日まで休み");
    expect(closureNow(pool, "9:00〜21:00", "2027-01-02")).toBeNull();
    expect(closureNow("年末年始（12月29日〜1月3日）、1月4日", null, "2026-12-29")).toBe("1月4日まで休み");
  });

  it("are read from the hours too when the source writes the closing days there and gives none of their own", () => {
    const library = "9:00〜19:00（月火水木金土日）。毎月第3木曜日は館内整理日のため休館;年末年始（12/29～1/3）は休館。";
    expect(closureNow(null, library, "2026-12-29")).toBe("1月3日まで休み");
    expect(closureNow(null, library, "2027-01-04")).toBeNull();
  });

  it("stay as they are when the source says 年末年始 without dates, since the dates differ by place and would be a guess", () => {
    for (const text of ["年末年始", "祝日、夏季、年末年始", "祝日・年末年始等"]) {
      expect(closureNow(text, "9:00〜22:00", "2027-01-01"), text).toBeNull();
    }
    expect(closureNow(null, "10:00〜20:00。年末・年始休", "2027-01-01")).toBeNull();
  });

  it("stay as they are when the dates are for one part or one kind of user, since the rest may be open", () => {
    for (const text of [
      "一時利用は12月29日〜1月3日が休み",
      "一時利用は月曜日、12月29日〜1月3日",
      "野球場 12月1日〜2月末日、多目的広場 年末年始（12月28日〜1月4日）",
      "テニスコート、多目的広場：12月28日から1月4日まで",
      "テニスコート：月曜日、12月28日〜1月4日",
      "テニスコート 月曜日、12月28日〜1月4日",
      "【テニスコート】月曜日、12月28日〜1月4日",
    ]) {
      expect(closureNow(text, "9:00〜17:00", "2027-01-01"), text).toBeNull();
    }
  });

  it("stay as they are when any other date in the closing days cannot be read, since it may open the place or lengthen the closure", () => {
    for (const text of [
      "12月31日、1月1日（テニスコート）",
      "12月29日、30日、31日",
      "12月31日、1月1日、2日、3日",
      "12月29日〜1月3日。1月2日、3日のみ開館",
      "年末年始（12月29日〜1月3日）。ただし元日は開館",
      "臨時開館、12月31日",
      "年末年始（12月29日〜1月3日）。トレーニング室は年中無休",
      "12月29日〜3日",
    ]) {
      for (const day of ["2026-12-31", "2027-01-01", "2027-06-01"]) expect(closureNow(text, "9:00〜17:00", day), `${text} on ${day}`).toBeNull();
    }
    for (const note of ["ただし1月2日は開館", "1月2日と3日は10:00〜15:00"]) {
      expect(closureNow(null, `9:00〜17:00。年末年始（12月29日〜1月3日）は休館。${note}`, "2027-01-02"), note).toBeNull();
    }
    expect(closureNow("年末年始（12月29日〜1月3日）。ただし1月2日は開館", "9:00〜17:00", "2027-01-02")).toBeNull();
    expect(closureNow("月曜日（12月29日〜1月3日を除く）", "9:00〜17:00", "2026-12-29")).toBeNull();
  });

  it("read the closing days that the open data of 阿見町 and 守谷市 put in the sentences of the hours, on the first and the last day", () => {
    const closedUntil = (hours: string, before: string, first: string, last: string, after: string, words: string) => {
      for (const day of [first, last]) expect(closureNow(null, hours, day), `${hours} on ${day}`).toBe(words);
      for (const day of [before, after]) expect(closureNow(null, hours, day), `${hours} on ${day}`).toBeNull();
    };
    const library = "9:00〜火～金19：00まで;土日祝17：00まで（火水木金土日）。毎月第3木曜日及び12月28日は館内整理日のため休館。;年末年始（12/29～1/3）は休館。";
    closedUntil(library, "2026-12-27", "2026-12-28", "2027-01-04", "2027-01-05", "1月4日まで休み");
    const museum = "9:00〜17:00（火水木金土日）。月曜日（月曜日が祝日の場合は翌火曜日）、年末年始（12月29日～1月3日）は休館;入館は16:30まで;電話受付は8:30～17:15";
    closedUntil(museum, "2026-12-28", "2026-12-29", "2027-01-04", "2027-01-05", "1月4日まで休み");
    const families = "9:00〜17:00（火水木金土日）。月曜休館（月曜日が祝日の場合は翌平日）・年末年始（12/28～1/3）休館";
    closedUntil(families, "2026-12-27", "2026-12-28", "2027-01-04", "2027-01-05", "1月4日まで休み");
    const children =
      "午前10時から午後6時まで（10月から4月は午後5時）\n ただし、中高生以上は午後8時まで利用できます。\n（注記）未就学児は、保護者同伴での利用となります。\n 休館日 毎月第1水曜日、12月29日から翌年1月3日、その他臨時に休館することがあります。";
    closedUntil(children, "2026-12-28", "2026-12-29", "2027-01-03", "2027-01-04", "1月3日まで休み");
  });

  it("read the closing days that a comma joins to the hours of entry or of the telephone, as the open data of 茨城県 does for 予科練平和記念館", () => {
    const museum = "09:00〜17:00（火水木金土日）。月曜日（月曜日が祝日の場合は翌火曜日）、年末年始（12月29日～1月3日）は休館、入館は16:30まで、電話受付は8:30～17:15";
    for (const day of ["2026-12-29", "2027-01-04"]) expect(closureNow(null, museum, day), day).toBe("1月4日まで休み");
    for (const day of ["2026-12-28", "2027-01-05"]) expect(closureNow(null, museum, day), day).toBeNull();
  });

  it("stay as they are when what a comma joins to the closing days may be about another day or another part", () => {
    for (const rest of ["入館は1月2日のみ15:00まで", "1月2日は10:00〜15:00", "屋外広場は9:00から", "入館は予約した人だけ", "入館は16:30まで、屋外広場は9:00から", "入館は16:30まで、月曜日は休館"]) {
      expect(closureNow(null, `9:00〜17:00。年末年始（12月29日〜1月3日）は休館、${rest}`, "2027-01-02"), rest).toBeNull();
    }
    expect(closureNow(null, "9:00〜17:00。体育館は月曜休館、12月29日〜1月3日は休館、入館は16:30まで", "2027-01-02")).toBeNull();
  });

  it("leave out an exception in the hours only when it gives a time of day and comes before the closing days, since one about a day may open the place", () => {
    const hours = (exception: string) => `10:00〜18:00。${exception}。12月29日〜1月3日は休館`;
    expect(closureNow(null, hours("ただし、中高生以上は午後8時まで利用できます"), "2027-01-02")).toBe("1月3日まで休み");
    for (const exception of ["ただし、元日は午後3時まで利用できます", "ただし、正月は午後3時まで利用できます", "ただし、祝日は午後3時まで利用できます", "ただし、1月2日は午後3時まで利用できます", "ただし、年始も利用できます", "ただし、屋外広場は利用できます", "ただし、29、30は利用できます"]) {
      expect(closureNow(null, hours(exception), "2027-01-02"), exception).toBeNull();
    }
    expect(closureNow(null, "10:00〜18:00。12月29日〜1月3日は休館。ただし、広場は午後3時まで利用できます", "2027-01-02")).toBeNull();
  });

  it("count the weekdays that the hours leave out of their list as closed, but only to lengthen a dated closure", () => {
    const hours = (days: string) => `9:00〜17:00（${days}）。年末年始（12/29～1/3）は休館`;
    expect(closureNow(null, hours("火水木金土日"), "2026-12-29")).toBe("1月4日まで休み");
    expect(closureNow(null, hours("月火水木金土日"), "2026-12-29")).toBe("1月3日まで休み");
    expect(closureNow("12月29日〜1月3日", "9:00〜17:00（水木金土日）", "2026-12-29")).toBe("1月5日まで休み");
    expect(closureNow(null, hours("火水木金土日"), "2027-01-18")).toBeNull();
    for (const text of [
      "9:00〜17:00（土日は18:00まで）",
      "9:00〜17:00（土日）、10:00〜15:00（火水木金）",
      "9:00〜19:00（火水木金土）、9:00〜17:00（月祝）",
      "9:00〜17:00（火水木金土日）、月曜日は12:00まで",
      "9:00〜17:00（火水木金土日）。月曜日は12:00まで",
      "9:00〜17:00。夜間延長（火水木金）は20:00まで",
    ]) {
      expect(closureNow("12月29日〜1月3日", text, "2026-12-29"), text).toBe("1月3日まで休み");
    }
    expect(closureNow("12月29日〜1月1日", "8:30〜17:15（月火水木金）。土日祝は9:00～16:00", "2026-12-29")).toBe("1月1日まで休み");
  });

  it("read a closing season that ends on the last day of a month, in a leap year too", () => {
    const season = "12月1日〜2月末日";
    for (const day of ["2026-12-01", "2026-12-29", "2027-02-28"]) expect(closureNow(season, "8:30〜21:00", day), day).toBe("2月28日まで休み");
    expect(closureNow(season, "8:30〜21:00", "2028-01-10")).toBe("2月29日まで休み");
    for (const day of ["2026-11-30", "2027-03-01"]) expect(closureNow(season, "8:30〜21:00", day), day).toBeNull();
    expect(closureNow("12月1日から翌年2月末まで", null, "2026-12-29")).toBe("2月28日まで休み");
    expect(closureNow("4月10日〜末日", null, "2027-04-10")).toBe("4月30日まで休み");
  });

  it("read a month that stands alone as closed from its first to its last day, but not one with a condition or for one part", () => {
    const pitch = "年末年始（12月28日〜1月4日）、2月";
    expect(closureNow(pitch, "9:00〜17:00", "2027-01-04")).toBe("1月4日まで休み");
    for (const day of ["2027-02-01", "2027-02-28"]) expect(closureNow(pitch, "9:00〜17:00", day), day).toBe("2月28日まで休み");
    for (const day of ["2027-01-31", "2027-03-01"]) expect(closureNow(pitch, "9:00〜17:00", day), day).toBeNull();
    for (const text of ["2月、6月（点検のため数日間）", "2月・6月（定期点検）", "館内整理日（2月、6月）", "2月、6月の第3火曜日", "プール\n年末年始、2月", "プール：年末年始、2月", "2月、プールは年末年始", "6月の定期点検の期間", "6月の定期点検の期間（日程は公式サイトで確認）", "2月（一部の日）", "2月・プール", "プール・2月"]) {
      expect(closureNow(text, "9:00〜17:00", "2027-06-10"), text).toBeNull();
      expect(closureNow(text, "9:00〜17:00", "2027-02-10"), text).toBeNull();
    }
    expect(closureNow("月曜日、12月29日〜1月3日。2月、6月の第3火曜日", "9:00〜17:00", "2026-12-30")).toBe("1月4日まで休み");
  });

  it("do not take the weekday after 第3月曜日 for one that is closed every week, since the week may be meant for both", () => {
    for (const text of ["第3月曜日・火曜日、12月28日〜1月4日", "第3土曜日及び日曜日、12月29日〜1月2日"]) {
      for (const day of ["2026-12-29", "2027-01-05"]) expect(closureNow(text, "9:00〜17:00", day), `${text} on ${day}`).toBeNull();
    }
  });

  it("say of the hall of 守谷市 only that it is closed on the days it calls 完全休館日, since its counter and rooms close on different days otherwise", () => {
    const hall =
      "・窓口業務時間（使用許可申請・諸証明発行等）\n平日の午前8時30分から午後5時15分\n土曜日、日曜日、祝日及び年末年始はお休みです。\n・貸館時間\n午前9時から午後9時（午後5時以降は予約が無いときは閉館）\n第3月曜日、年末年始はお休みです\n午後5時以降の利用は、2日前（土曜日、日曜日、祝日や休館日にあたる場合は直前の平日）までに申請し許可を受けてください。\n休館日\n・毎月第3月曜日は貸館休館日（窓口業務は実施）\n・祝日の第3月曜日は完全休館日\n・年末年始期間（12月29日から1月3日）は完全休館日";
    for (const day of ["2026-12-29", "2027-01-03"]) expect(closureNow(null, hall, day), day).toBe("1月3日まで休み");
    expect(closureNow(null, hall.replaceAll("\n", " "), "2026-12-29")).toBe("1月3日まで休み");
    expect(closureNow(null, hall.replaceAll("\n", "\r\n"), "2026-12-29")).toBe("1月3日まで休み");
    for (const day of ["2026-12-28", "2027-01-04", "2027-01-18"]) expect(closureNow(null, hall, day), day).toBeNull();
    const usual = "9:00〜21:00\n年末年始（12月29日から1月3日）は完全休館日";
    expect(closureNow(null, usual, "2027-01-02")).toBe("1月3日まで休み");
    expect(closureNow(null, `${usual}\n・毎週火曜日は休館日`, "2027-01-02")).toBe("1月3日まで休み");
    for (const other of ["ただし、1月2日は窓口を開けます", "なお、1月2日と3日は10:00〜15:00に開館します", "・1月4日は館内整理のため休館日", "【図書室】\n年末年始（12月31日から1月1日）は休館日", "・毎週月曜日は休館日", "・毎月第1月曜日は休館日", "開館日（火水木金土日）"]) {
      expect(closureNow(null, `${usual}\n${other}`, "2027-01-02"), other).toBeNull();
    }
    expect(closureNow("月曜日、年末年始（12月29日〜1月3日。1月2日は開館）", usual, "2027-01-02")).toBeNull();
  });

  it("say that a place named by its parts is closed only while every part is, up to the first that opens, when the hours name the same parts", () => {
    const text = "野球場 12月1日〜2月末日、多目的広場 年末年始（12月28日〜1月4日）";
    const hours = "野球場 8:30〜21:00、多目的広場 9:00〜17:00（5〜8月は19:00まで）";
    for (const day of ["2026-12-28", "2027-01-04"]) expect(closureNow(text, hours, day), day).toBe("1月4日まで休み");
    for (const day of ["2026-12-27", "2027-01-05"]) expect(closureNow(text, hours, day), day).toBeNull();
    for (const other of [`${hours}、テニスコート 9:00〜17:00`, `${hours}。1月1日は開場`, `${hours}。テニスコートは8:00〜18:00`, "9:00〜17:00", null]) expect(closureNow(text, other, "2027-01-01"), String(other)).toBeNull();
    for (const other of ["野球場 月曜日・年末年始（12月29日〜1月3日）、多目的広場 月曜日・年末年始（12月29日〜1月3日）", "野球場 年末年始（12月29日〜1月3日）、多目的広場 年末年始（12月29日〜1月3日）。いずれも月曜日は休み"]) {
      expect(closureNow(other, hours, "2027-01-01"), other).toBeNull();
    }
  });

  it("read the dates beside a weekly closing day whose condition is not about the New Year, and beside a part that closes for longer", () => {
    const park = "火曜日（祝日の場合は開園。夏休みの期間は火曜日も開園し、日程は公式サイトで確認）、年末年始（12月29日〜1月3日）。陸上競技場は1月と2月も休場";
    const hours = "9:00〜21:00（屋外施設は6〜9月のみ6:00から）";
    for (const day of ["2026-12-29", "2027-01-03"]) expect(closureNow(park, hours, day), day).toBe("1月3日まで休み");
    for (const day of ["2026-12-28", "2027-01-04", "2027-02-10"]) expect(closureNow(park, hours, day), day).toBeNull();
    for (const text of ["火曜日（年始は開園）、12月29日〜1月3日", "火曜日（正月は開園）、12月29日〜1月3日", "火曜日（1月2日は開園）、12月29日〜1月3日", "火曜日、12月29日〜1月3日。陸上競技場は1月2日も開場"]) {
      expect(closureNow(text, hours, "2027-01-02"), text).toBeNull();
    }
    for (const note of ["夏休みの期間は開館、冬休みの期間も開館", "夏休みの期間は開館。1月4日は開館"]) {
      expect(closureNow(`月曜日（祝日の場合は翌日。${note}）、12月29日〜1月3日`, "9:00〜17:00", "2027-01-02"), note).toBeNull();
    }
    const summer = "月曜日（祝日の場合は翌日。夏休みの期間は月曜日も開館）、8月13日〜15日、12月29日〜1月3日";
    expect(closureNow(summer, "9:00〜17:00", "2027-08-13")).toBe("8月15日まで休み");
    expect(closureNow(summer, "9:00〜17:00", "2027-08-16")).toBeNull();
    expect(closureNow(summer, "9:00〜17:00", "2027-01-02")).toBe("1月4日まで休み");
  });

  it("read the day of tidying that has its dates in brackets as one more closed day, joined to the closure it touches", () => {
    const text = "館内整理日（指定月の第3木曜日、12月28日）、12月29日〜1月3日";
    for (const day of ["2026-12-28", "2026-12-29", "2027-01-03"]) expect(closureNow(text, "9:00〜17:00", day), day).toBe("1月3日まで休み");
    for (const day of ["2026-12-27", "2027-01-04", "2027-01-21"]) expect(closureNow(text, "9:00〜17:00", day), day).toBeNull();
    for (const note of ["12月32日", "1月4日は開館", "12月28日の午前", "変更する場合あり、1月4日"]) {
      expect(closureNow(`館内整理日（${note}）、12月29日〜1月3日`, "9:00〜17:00", "2026-12-29"), note).toBeNull();
    }
  });

  it("read a closing week that one month moves, by the week of the month in question, so the closure goes on over it", () => {
    const text = "第3金曜日（8月は第4金曜日）、12月29日〜1月4日";
    expect(closureNow(text, "9:00〜18:45", "2026-12-29")).toBe("1月4日まで休み");
    for (const day of ["2027-01-15", "2027-08-20", "2027-08-27"]) expect(closureNow(text, "9:00〜18:45", day), day).toBeNull();
    expect(closureNow("第1月曜日（8月は第2月曜日）、12月29日〜1月3日", null, "2026-12-29")).toBe("1月4日まで休み");
    expect(closureNow("第1月曜日（1月は第2月曜日）、12月29日〜1月3日", null, "2026-12-29")).toBe("1月3日まで休み");
    expect(closureNow("第3金曜日（8月は開館）、12月29日〜1月4日", "9:00〜18:45", "2026-12-29")).toBeNull();
  });

  it("go on over the next weekday after a holiday when the place is closed on it, however many days later it comes", () => {
    expect(closureNow("木曜日、祝日の次の平日、12月29日〜1月3日", null, "2026-12-29")).toBe("1月4日まで休み");
    expect(closureNow("木曜日、祝日の次の平日、12月29日〜1月5日", null, "2026-12-29")).toBe("1月5日まで休み");
    expect(closureNow("木曜日、祝日の次の平日、12月29日〜1月3日", null, "2027-02-12")).toBeNull();
  });

  it("stay as they are for a date that does not exist, or one the text leaves open", () => {
    for (const text of ["12月32日〜1月3日", "13月1日〜1月3日", "12月1日〜13月末日", "12月下旬〜1月3日", "12月29日〜"]) {
      expect(closureNow(text, "9:00〜17:00", "2027-01-01"), text).toBeNull();
    }
  });

  it("name the longer closure of the whole place, but not one of a part, because on these days no part is open", () => {
    const works = (part: string) => `2026年10月1日〜2027年1月31日は工事のため${part}。火曜日、年末年始（12月29日〜1月3日）`;
    expect(closureNow(works("休館"), "9:00〜19:00", "2026-12-29")).toBe("1月31日まで休館");
    expect(closureNow(works("アリーナを使用停止"), "9:00〜19:00", "2026-12-29")).toBe("1月3日まで休み");
    expect(closureNow(works("アリーナを使用停止"), "9:00〜19:00", "2027-01-04")).toBe("9:00〜19:00（1月31日までアリーナを使用停止）");
  });

  it("still name the closure when the place opens on some weekdays or holidays, since those are not the dated days", () => {
    for (const text of ["火曜日（祝日の場合は開館）、12月29日〜1月3日", "火曜日、祝日の翌日（土・日曜日に当たる場合は開館）、12月29日〜1月3日"]) {
      expect(closureNow(text, null, "2026-12-29"), text).toBe("1月3日まで休み");
    }
  });

  it("stay as they are when the dates cover the whole year, since a place that never opens is a misreading", () => {
    expect(closureNow("1月1日〜12月31日", "9:00〜17:00", "2027-01-02")).toBeNull();
  });

  it("understand the closing days of the study spaces, the central library of つくば市, the facilities of the four cities taken in whole and the sports places as the import writes them, but for one that needs the parts named in the hours", () => {
    const texts = (value: unknown): string[] => {
      if (typeof value !== "object" || value === null) return [];
      const { closed_days_text: text, ...rest } = value as Record<string, unknown>;
      return [...(typeof text === "string" ? [text] : []), ...Object.entries(rest).flatMap(([key, inner]) => (key === "evidence" ? [] : texts(inner)))];
    };
    const notices = (file: string) =>
      texts(JSON.parse(readFileSync(new URL(`../../../../pipeline/src/tsukuba_pipeline/adapters/${file}.json`, import.meta.url), "utf8"))).map((text) => ({
        text,
        words: closureNow(text, null, "2027-01-01"),
      }));
    expect(notices("venues").filter(({ text }) => text.endsWith("特別整理期間"))).toEqual([
      { text: "月曜日（祝日の場合はその翌日）、年末年始（12月28日〜1月4日）、館内整理日、特別整理期間", words: "1月4日まで休み" },
    ]);
    const cities = ["ryugasaki", "shimotsuma", "toride", "ushiku"].flatMap((city) => notices(`city_venues/${city}`));
    const dated = cities.filter(({ text }) => /12月\d+日〜(?:1月\d日|2月末日)|1月1日〜/.test(text));
    expect(dated.length).toBeGreaterThan(100);
    expect(dated.filter(({ words }) => !words)).toEqual([]);
    const spaces = notices("workspaces");
    expect(spaces.filter(({ words }) => words).map(({ text, words }) => `${text} → ${words}`)).toEqual([
      "祝日、夏季、年末年始（12月29日〜1月3日） → 1月3日まで休み",
      "年末年始（12月28日〜1月4日）。ほかに、学校休業期間を除く平日、図書館の休館日、図書館の事業で使う日 → 1月4日まで休み",
      "年末年始（12月29日〜1月3日）、1月10日、1月18日。ほかに、つくばカピオの臨時休館日、催しで使う日 → 1月3日まで休み",
      "年末年始（12月29日〜1月3日） → 1月3日まで休み",
      "12月29日〜1月3日、臨時休館日 → 1月3日まで休み",
      "月曜日（第1月曜日・祝日を除く）、年末年始（12月28日〜1月4日）、特別整理日 → 1月4日まで休み",
      "月曜日（祝日を除く）、祝日の翌日、月末整理休館日、12月29日〜1月4日、特別整理期間 → 1月4日まで休み",
      "第2月曜日（祝日のときは翌日）、1月1日〜3日、特別館内整理期間 → 1月3日まで休み",
      "第2・第4月曜日（祝日のときは次の平日）、12月31日〜1月3日、特別整理期間 → 1月3日まで休み",
      "12月29日〜1月3日、2月11日 → 1月3日まで休み",
      "祝日、12月29日〜1月3日 → 1月3日まで休み",
      "月曜日、祝日、年末年始（12月29日〜1月3日） → 1月4日まで休み",
      "2026年12月27日〜2027年1月5日は年末年始のため休館。月曜日（祝日の場合は開館）、12月28日〜1月4日、1月12日、特別整理期間。ほかに、毎月最終水曜日 → 1月5日まで休館",
      "月曜日、館内整理日（指定月の第3木曜日、12月28日）、12月29日〜1月3日、特別整理期間 → 1月4日まで休み",
      "月曜日（祝日のときは次の平日）、年末年始（12月27日〜1月4日） → 1月4日まで休み",
      "月曜日（祝日を除く）、祝日の次の平日、第3金曜日（8月は第4金曜日）、12月29日〜1月4日、1月18日〜22日、特別整理期間 → 1月4日まで休み",
      "月曜日（祝日を除く）、祝日の翌日、月末整理休館日、12月29日〜1月4日、特別整理期間 → 1月4日まで休み",
      "月曜日（祝日を除く）、祝日の翌日、月末整理休館日、12月29日〜1月4日、特別整理期間 → 1月4日まで休み",
    ]);
    expect(spaces.filter(({ text, words }) => !words && /12月(?:2[89]|3[01])日/.test(text)).map(({ text }) => text)).toEqual(["一時利用は12月29日〜1月3日が休み"]);
    const seasons = (day: string) =>
      texts(JSON.parse(readFileSync(CHECKED_HOURS, "utf8"))).filter((text) => closureNow(text, null, day) === "2月28日まで休み");
    expect(seasons("2027-02-10")).toEqual(["12月1日〜2月末日", "年末年始（12月28日〜1月4日）、2月"]);
    const unread = notices("sports_hours").filter(({ text, words }) => !words && /12月(?:2[89]|3[01])日/.test(text));
    expect(unread.map(({ text }) => text)).toEqual([
      "野球場 12月1日〜2月末日、多目的広場 年末年始（12月28日〜1月4日）",
    ]);
  });

  it("name the last day off of the childrens centers of つくば市, whose text ends with where to ask about the other closings", () => {
    const others = "ほかの休みは各館に確認";
    const weekday = `土曜日（第2土曜日を除く）、日曜日・祝日・年末年始（12月29日〜1月3日）。${others}`;
    for (const text of [`祝日・年末年始（12月29日〜1月3日）。${others}`, weekday]) {
      for (const day of ["2026-12-29", "2027-01-03"]) expect(closureNow(text, null, day), day).toBe("1月3日まで休み");
      expect(closureNow(text, null, "2027-01-04")).toBeNull();
    }
  });

  it("go on over the weekly closing days that touch the dates, so nobody comes on a Monday that follows them", () => {
    const text = "月曜日（祝日の場合はその翌日）、年末年始（12月29日〜1月3日）";
    for (const day of ["2026-12-29", "2027-01-03", "2027-01-04"]) expect(closureNow(text, "9:00〜17:00", day), day).toBe("1月4日まで休み");
    for (const day of ["2026-12-28", "2027-01-05"]) expect(closureNow(text, "9:00〜17:00", day), day).toBeNull();
    expect(closureNow("第1月曜日、12月29日〜1月3日", null, "2026-12-29")).toBe("1月4日まで休み");
    expect(closureNow("月曜日（第1月曜日・祝日を除く）、12月29日〜1月3日", null, "2026-12-29")).toBe("1月3日まで休み");
  });

  it("do not count a holiday as a weekly closing day, since many places open on it", () => {
    expect(closureNow("月曜日（祝日の場合はその翌日）、1月10日", null, "2027-01-10")).toBe("1月10日まで休み");
  });

  it("say nothing of weekly closing days away from the dates, since the list has never shown those", () => {
    expect(closureNow("月曜日、12月29日〜1月3日", "9:00〜17:00", "2027-01-18")).toBeNull();
    expect(closureNow("月曜日", "9:00〜17:00", "2027-01-18")).toBeNull();
  });

  it("join a closure for works of the whole place with the dates that touch it, before or after", () => {
    const works = (from: string, to: string) => `${from}〜${to}は工事のため休館。年末年始（12月29日〜1月3日）`;
    expect(closureNow(works("2026年10月1日", "2026年12月31日"), null, "2026-12-30")).toBe("1月3日まで休み");
    expect(closureNow(works("2027年1月4日", "2027年1月31日"), null, "2026-12-30")).toBe("1月31日まで休館");
  });

  it("join closures that have only a weekly closing day between them", () => {
    expect(closureNow("2027年1月5日〜2027年1月31日は工事のため休館。月曜日、12月29日〜1月3日", null, "2026-12-29")).toBe("1月31日まで休館");
    expect(closureNow("月曜日、12月29日〜1月3日、1月5日", null, "2026-12-29")).toBe("1月5日まで休み");
  });

  it("ignore works with a date that does not exist instead of failing, since one typing error would take the notices off every card in the list", () => {
    expect(closureNow("2026年12月1日〜2027年2月32日は工事のため休館", "9:00〜17:00", "2026-12-28")).toBeNull();
    expect(closureNow("2026年12月1日〜2027年13月1日は工事のため休館。12月29日〜1月3日", "9:00〜17:00", "2026-12-29")).toBe("1月3日まで休み");
  });
});

describe("a list of places", () => {
  it("changes only the hours of the places under a closure today", () => {
    const rows = [
      { public_id: "library", hours_text: "9:00〜19:00" },
      { public_id: "other", hours_text: "10:00〜17:00" },
    ];
    const closed = [{ closed_days_text: LIBRARY, entities: { public_id: "library" } }];
    expect(withClosures(rows, closed, "2026-12-28").map((row) => row.hours_text)).toEqual(["1月31日まで休館", "10:00〜17:00"]);
    expect(withClosures(rows, closed, "2027-02-01")).toEqual(rows);
  });

  it("keeps the usual hours of a wholly closed place beside the notice, so a card can hold its shape, but not of one that is open in part", () => {
    const rows = [
      { public_id: "plaza", hours_text: "8:30〜21:00" },
      { public_id: "gym", hours_text: "9:00〜22:00" },
      { public_id: "other", hours_text: "10:00〜17:00" },
    ];
    const closed = [
      { closed_days_text: "12月29日〜1月3日", entities: { public_id: "plaza" } },
      { closed_days_text: "2026年10月1日〜2027年1月4日はアリーナを使用停止", entities: { public_id: "gym" } },
    ];
    expect(withClosures(rows, closed, "2026-12-29")).toEqual([
      { public_id: "plaza", hours_text: "1月3日まで休み", usual_hours_text: "8:30〜21:00" },
      { public_id: "gym", hours_text: "9:00〜22:00（1月4日までアリーナを使用停止）" },
      { public_id: "other", hours_text: "10:00〜17:00" },
    ]);
  });

  it("reads the closing days in the hours of a row that has none of its own", () => {
    const rows = [{ public_id: "library", hours_text: "9:00〜19:00。年末年始（12/29～1/3）は休館" }];
    expect(withClosures(rows, [], "2026-12-29").map((row) => row.hours_text)).toEqual(["1月3日まで休み"]);
  });

  it("asks the database for the closing days of every place that has any, and leaves the reading to the code above", () => {
    expect(functionBody("closuresToday")).toContain('.not("closed_days_text", "is", null)');
  });

  it("keeps the last closures that were read when a later read fails, because a failure is thrown and never cached as an empty list", () => {
    const body = functionBody("closuresToday");
    expect(body).toContain('"use cache: remote";');
    expect(body).toContain('fail("places", error)');
  });

  it("is still shown, with the usual hours, when the closures have never been read, and the failure is logged", () => {
    const body = functionBody("withTodaysClosures");
    expect(body).not.toContain("use cache");
    expect(body).toMatch(/catch[^}]*console\.error\(/);
  });

  it("goes by the day on which the closures were read, so a card can be up to an hour late on the first and the last day of a closure", () => {
    expect(functionBody("closuresToday")).toContain("today: tokyoToday(new Date())");
  });

  it("shows closures in every read that ends in cards of places, the parks near a place and the featured places included", () => {
    expect(functionBody("searchPlaces")).toContain("withTodaysClosures(");
    expect(functionBody("nearbyPlaces")).toContain("withTodaysClosures(");
    expect(functionBody("featuredPlaces")).toContain("withTodaysClosures(");
  });
});
