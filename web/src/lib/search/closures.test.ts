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
