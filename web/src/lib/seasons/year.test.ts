import { describe, expect, it } from "vitest";
import { SEASON_GUIDES } from ".";
import { SEASON_THEMES } from "./themes";
import { SEASON_DATES, sakuraKinds, seasonDateYears, seasonYear, tenDays, type SeasonDate } from "./year";

const at = (day: string) => new Date(`${day}T12:00:00+09:00`);
const row = (day: string, slug: string, shown: string[] = [], dates?: Readonly<Record<string, readonly SeasonDate[]>>) =>
  seasonYear(at(day), shown, dates).rows.find((r) => r.slug === slug)!;
const one = (startsOn: string, endsOn = startsOn): SeasonDate[] => [{ event: "祭り", startsOn, endsOn, url: "https://example.com/" }];
const marks = (day: string, dates: SeasonDate[]) => row(day, "hanabi", [], { hanabi: dates }).marks;

describe("the evidence behind each season", () => {
  const all = Object.entries(SEASON_DATES).flatMap(([slug, dates]) => dates.map((date) => ({ slug, ...date })));

  it("gives every date an event, a year and the official page it was read on, since a season nobody can check is left out rather than guessed", () => {
    for (const { slug, event, startsOn, endsOn, url } of all) {
      expect(event.trim(), slug).not.toBe("");
      for (const day of [startsOn, endsOn]) {
        expect(day, event).toMatch(/^20\d\d-\d\d-\d\d$/);
        expect(new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10), event).toBe(day);
      }
      expect(startsOn <= endsOn, event).toBe(true);
      expect(url, event).toMatch(/^https:\/\//);
    }
  });

  it("uses none of the sites that docs/data-sources.md and docs/event-picks.md rule out, nor fireworks or autumn leaves portals", () => {
    for (const { url } of all) {
      expect(url).not.toMatch(/ttca\.jp|ibarakiguide\.jp|tsukubamirai|tsukuba\.ac\.jp|toridebunka|toride-kankou|pref\.ibaraki\.jp|walkerplus|weathernews|jorudan/);
    }
  });

  it("belongs to a theme of the page, and never to a flower, whose season comes from its own guide", () => {
    const themes = SEASON_THEMES.map((theme) => theme.slug);
    for (const slug of Object.keys(SEASON_DATES)) expect(themes).toContain(slug);
    for (const { slug } of SEASON_GUIDES) expect(Object.keys(SEASON_DATES)).not.toContain(slug);
  });

  it("tells the years it spans, so the page can say whose dates it draws", () => {
    expect(seasonDateYears({ hanabi: one("2026-08-08") })).toBe("2026年");
    expect(seasonDateYears({ hanabi: one("2026-08-08"), newyear: one("2026-12-31", "2028-01-03") })).toBe("2026〜2028年");
  });

  it("leaves the usual time that a city calendar gives for every year out of those years, since nothing was held on those days", () => {
    expect(seasonDateYears({ hanabi: one("2026-08-08"), koyo: [{ ...one("2021-11-01", "2021-11-30")[0], usual: true }] })).toBe("2026年");
    expect(seasonDateYears()).toBe("2026〜2027年");
  });

  it("takes the time of the autumn leaves from the calendar of flowers and trees by つくば市, which says 11月上旬〜下旬, not from the nights the cable car runs late", () => {
    expect(SEASON_DATES.koyo.map(({ usual, url }) => ({ usual, url }))).toEqual([
      { usual: true, url: "https://www.city.tsukuba.lg.jp/material/files/group/110/calendar.pdf" },
    ]);
    expect(row("2026-12-28", "koyo").when).toBe("11月上旬〜下旬");
  });

  it("leaves out Christmas, for which no dated event of this area was found", () => {
    expect(SEASON_DATES.christmas).toBeUndefined();
    expect(seasonYear(at("2026-12-28"), []).rows.map((r) => r.slug)).not.toContain("christmas");
  });
});

describe("the twelve months", () => {
  it("start at the month of today in Japan, so what comes next is read from left to right even at the end of December", () => {
    expect(seasonYear(at("2026-12-28"), []).months).toEqual([12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(seasonYear(new Date("2026-12-31T23:59:00+09:00"), []).months[0]).toBe(12);
    expect(seasonYear(new Date("2027-01-01T00:00:00+09:00"), []).months[0]).toBe(1);
  });

  it("put today inside the first of them", () => {
    expect(seasonYear(at("2027-01-01"), []).today).toBe(0);
    expect(seasonYear(at("2027-04-16"), []).today).toBeCloseTo((15 / 30 / 12) * 100);
    expect(seasonYear(at("2026-12-31"), []).today).toBeLessThan(100 / 12);
  });
});

describe("the marks of a season", () => {
  it("cover the first through the last day, on months of equal width", () => {
    const [april, ...others] = marks("2027-01-10", one("2026-04-01", "2026-04-30"));
    expect(others).toEqual([]);
    expect(april.left).toBe(25);
    expect(april.width).toBeCloseTo(100 / 12);
  });

  it("are drawn at the same time of the year in whatever year the evidence is from", () => {
    expect(marks("2030-01-10", one("2026-04-01", "2026-04-30"))).toEqual(marks("2027-01-10", one("2026-04-01", "2026-04-30")));
  });

  it("run on across the New Year, and are cut at both ends of the twelve months instead of leaving the chart", () => {
    const winter = one("2026-11-16", "2027-02-28");
    const [january, november] = marks("2027-01-10", winter);
    expect(january.left).toBe(0);
    expect(january.width).toBeCloseTo(100 / 6);
    expect(november.left + november.width).toBeCloseTo(100);
    const [through] = marks("2026-06-10", winter);
    expect(through.width).toBeCloseTo((3.5 / 12) * 100);
  });

  it("join days up to ten days apart, so festivals on two weekends in a row are one season, and leave the rest apart", () => {
    expect(marks("2027-01-10", [...one("2026-07-25", "2026-07-26"), ...one("2026-08-01", "2026-08-02")])).toHaveLength(1);
    expect(marks("2027-01-10", [...one("2026-08-08"), ...one("2026-09-12")])).toHaveLength(2);
    expect(marks("2027-01-10", [...one("2026-02-03"), ...one("2027-02-11")])).toHaveLength(1);
  });

  it("stay for the rest of the month when their days are past, but as over, and only the season of today is on, not the one that comes a year later", () => {
    const states = (day: string, dates: SeasonDate[]) => marks(day, dates).map((mark) => mark.state);
    expect(states("2027-01-20", one("2027-01-09"))).toEqual(["over"]);
    expect(states("2027-01-09", one("2027-01-09"))).toEqual(["on"]);
    expect(states("2027-01-08", one("2027-01-09"))).toEqual(["coming"]);
    expect(states("2026-12-28", one("2026-11-21", "2027-02-28"))).toEqual(["on", "coming"]);
  });

  it("accept a leap day as evidence", () => {
    expect(marks("2027-01-20", one("2028-02-20", "2028-02-29"))).toHaveLength(1);
  });
});

describe("the row of a season", () => {
  it("is marked as on from its first day through its last", () => {
    const on = (day: string) => row(day, "koinobori").on;
    expect([on("2027-04-10"), on("2027-04-11"), on("2027-05-08"), on("2027-05-09")]).toEqual([false, true, true, false]);
  });

  it("leads to its own part of the page only while the page has events of it, and to the page of the flower at any time", () => {
    expect(row("2026-12-28", "newyear", ["newyear"]).href).toBe("#newyear");
    expect(row("2026-12-28", "hanabi", ["newyear"]).href).toBeNull();
    expect(row("2026-12-28", "ume").href).toBe("/seasons/ume");
    expect(row("2026-12-28", "sakura").href).toBe("/seasons/sakura");
  });

  it("says its time in thirds of a month, not in days, since the days of the coming year are not announced", () => {
    expect(row("2026-12-28", "hanabi").when).toBe("8月上旬、9月中旬、11月上旬");
    expect(row("2026-12-28", "koinobori").when).toBe("4月中旬〜5月上旬");
    for (const { when } of seasonYear(at("2026-12-28"), []).rows) expect(when).not.toMatch(/\d日/);
  });

  it("begins its words with the next time it comes, and says each time once", () => {
    expect(row("2027-08-20", "hanabi").when).toBe("9月中旬、11月上旬、8月上旬");
  });

  it("repeats the words of the guide for a flower, so the page does not state the same season in two ways", () => {
    for (const guide of SEASON_GUIDES) expect(row("2026-12-28", guide.slug).when).toBe(guide.blooms.text);
  });

  it("tells which cherries the long mark spans and when ソメイヨシノ bloom, in the words of the guide, since most readers take 桜 for that one kind", () => {
    const { rows } = SEASON_GUIDES.find((guide) => guide.slug === "sakura")!.tables.find((table) => table.first)!;
    expect(sakuraKinds()).toBe("桜は河津桜から八重桜まで。ソメイヨシノは3月下旬〜4月上旬。");
    expect([rows[0].label, rows.at(-1)!.label]).toEqual(["河津桜", "八重桜"]);
    expect(rows.find((r) => r.label === "ソメイヨシノ")!.when).toBe("3月下旬〜4月上旬");
  });

  it("comes in the order in which the seasons come from today, with what is on first and what has the longest to wait last", () => {
    const order = (day: string) => seasonYear(at(day), []).rows.map((r) => r.slug);
    expect(order("2026-12-28")).toEqual([
      "illumination", "newyear", "dezomeshiki", "dondoyaki", "ume", "hinamatsuri", "setsubun", "sakura", "koinobori", "natsumatsuri", "hanabi", "koyo",
    ]);
    expect(order("2027-03-25").slice(0, 3)).toEqual(["ume", "sakura", "koinobori"]);
    expect(order("2027-03-25").slice(-2)).toEqual(["hinamatsuri", "setsubun"]);
  });
});

describe("thirds of a month", () => {
  it.each([
    ["2027-02-10", "2027-02-10", "2月上旬"],
    ["2027-02-11", "2027-02-11", "2月中旬"],
    ["2027-02-21", "2027-02-28", "2月下旬"],
    ["2027-02-01", "2027-02-20", "2月上旬〜中旬"],
    ["2026-11-21", "2027-02-28", "11月下旬〜2月下旬"],
  ])("puts %s to %s as %s", (from, to, text) => {
    expect(tenDays(from, to)).toBe(text);
  });
});
