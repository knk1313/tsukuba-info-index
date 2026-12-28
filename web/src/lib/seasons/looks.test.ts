import { describe, expect, it } from "vitest";
import { SEASON_LOOKS, seasonLook } from "./looks";

const noon = (day: string) => new Date(`${day}T12:00:00+09:00`);
const DAY = 24 * 60 * 60 * 1000;
const daysFrom = (first: string, count: number) => Array.from({ length: count }, (_, i) => new Date(noon(first).getTime() + i * DAY).toISOString().slice(0, 10));

describe("season looks", () => {
  it.each([
    ["a common year", "2027-01-01", 365],
    ["a leap year with February 29", "2028-01-01", 366],
  ])("covers every day of %s with exactly one look, so no day is left without a picture and no two overlap", (_, first, count) => {
    for (const day of daysFrom(first, count)) {
      const key = day.slice(5);
      const matching = SEASON_LOOKS.filter(({ from, to }) => (from <= to ? from <= key && key <= to : from <= key || key <= to));
      expect(matching, day).toHaveLength(1);
      expect(seasonLook(noon(day)), day).toBe(matching[0]);
    }
  });

  it("follows the year in order, each look starting the day after the one before it ends", () => {
    const starts = daysFrom("2026-12-26", 365).filter((day, i, all) => i === 0 || seasonLook(noon(day)) !== seasonLook(noon(all[i - 1])));
    expect(starts.map((day) => seasonLook(noon(day)).slug)).toEqual(SEASON_LOOKS.map(({ slug }) => slug));
    expect(starts.map((day) => day.slice(5))).toEqual(SEASON_LOOKS.map(({ from }) => from));
  });

  it("keeps the new year look across December 31 and January 1", () => {
    expect(seasonLook(noon("2026-12-31")).slug).toBe("newyear");
    expect(seasonLook(noon("2027-01-01")).slug).toBe("newyear");
  });

  it("changes at midnight in Tokyo, not at midnight UTC", () => {
    expect(seasonLook(new Date("2027-03-14T23:59:59+09:00")).slug).toBe("ume");
    expect(seasonLook(new Date("2027-03-15T00:00:00+09:00")).slug).toBe("sakura");
  });

  it("takes the carp streamers down soon after Children's Day and shows planted rice fields for the rest of May", () => {
    expect(seasonLook(noon("2027-05-05")).slug).toBe("koinobori");
    expect(seasonLook(noon("2027-05-11")).slug).toBe("taue");
  });
});
