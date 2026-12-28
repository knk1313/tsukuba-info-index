import { describe, expect, it } from "vitest";
import { holidayName } from "./holidays";

function holidaysOf(year: number): [string, string][] {
  const found: [string, string][] = [];
  for (const date = new Date(Date.UTC(year, 0, 1)); date.getUTCFullYear() === year; date.setUTCDate(date.getUTCDate() + 1)) {
    const iso = date.toISOString().slice(0, 10);
    const name = holidayName(iso);
    if (name) found.push([iso, name]);
  }
  return found;
}

describe("Japanese public holidays", () => {
  it("names every holiday of 2027, with 3/22 off because the spring equinox falls on a Sunday", () => {
    expect(holidaysOf(2027)).toEqual([
      ["2027-01-01", "元日"],
      ["2027-01-11", "成人の日"],
      ["2027-02-11", "建国記念の日"],
      ["2027-02-23", "天皇誕生日"],
      ["2027-03-21", "春分の日"],
      ["2027-03-22", "振替休日"],
      ["2027-04-29", "昭和の日"],
      ["2027-05-03", "憲法記念日"],
      ["2027-05-04", "みどりの日"],
      ["2027-05-05", "こどもの日"],
      ["2027-07-19", "海の日"],
      ["2027-08-11", "山の日"],
      ["2027-09-20", "敬老の日"],
      ["2027-09-23", "秋分の日"],
      ["2027-10-11", "スポーツの日"],
      ["2027-11-03", "文化の日"],
      ["2027-11-23", "勤労感謝の日"],
    ]);
  });

  it("moves a holiday on a Sunday past the holidays that follow it, as in May 2026", () => {
    expect(holidayName("2026-05-03")).toBe("憲法記念日");
    expect(holidayName("2026-05-06")).toBe("振替休日");
  });

  it("closes a single weekday left between two holidays, as on 2026-09-22", () => {
    expect(holidayName("2026-09-21")).toBe("敬老の日");
    expect(holidayName("2026-09-22")).toBe("国民の休日");
    expect(holidayName("2026-09-23")).toBe("秋分の日");
  });

  it("calculates the equinoxes for later years, so no table has to be extended each year; the official day is only fixed the February before", () => {
    expect(holidayName("2028-03-20")).toBe("春分の日");
    expect(holidayName("2028-09-22")).toBe("秋分の日");
  });

  it("does not count the days around New Year that offices close, since only 1/1 is a public holiday", () => {
    for (const day of ["2026-12-29", "2026-12-31", "2027-01-02", "2027-01-03"]) expect(holidayName(day)).toBeNull();
  });
});
