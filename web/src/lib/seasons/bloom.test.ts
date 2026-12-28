import { describe, expect, it } from "vitest";
import { SEASON_GUIDES, type BloomReport } from ".";
import { BLOOM_STAGES, currentBloom, currentReports } from "./bloom";
import { BLOOM_REPORTS } from "./bloom-reports";

const at = (day: string) => new Date(`${day}T12:00:00+09:00`);
const source = { name: "市", url: "https://example.com/" };
const report = (over: Partial<BloomReport> = {}): BloomReport => ({ spot: "a", date: "2027-03-27", stage: "opening", words: "3分咲き", source, ...over });

describe("current state of bloom", () => {
  it("counts a report as the current state for 7 days, since cherry blossoms go from opening to full bloom in about a week", () => {
    expect(currentReports([report()], at("2027-04-03"))).toHaveLength(1);
    expect(currentReports([report()], at("2027-04-04"))).toEqual([]);
  });

  it("never shows last year's report as the current state, even on the same day of the year", () => {
    expect(currentReports([report({ date: "2026-03-27" })], at("2027-03-27"))).toEqual([]);
  });

  it("ignores a report dated after today, which can only be a typing mistake", () => {
    expect(currentReports([report({ date: "2027-03-28" })], at("2027-03-27"))).toEqual([]);
  });

  it("goes by the date in Japan, so a report of today is shown from the morning", () => {
    expect(currentReports([report({ date: "2027-03-27" })], new Date("2027-03-26T15:30:00Z"))).toHaveLength(1);
  });

  it("keeps only the newest report of each kind of tree at a place, so an old state never stands beside the new one", () => {
    const newer = report({ date: "2027-03-30", stage: "peak", words: "満開" });
    const weeping = report({ variety: "枝垂れ桜", stage: "falling", words: "散り始め" });
    expect(currentReports([report(), newer, weeping], at("2027-03-31"))).toEqual([newer, weeping]);
  });

  it("takes the later line of two reports of the same day, so a correction added below wins", () => {
    const fixed = report({ stage: "peak", words: "満開" });
    expect(currentReports([report(), fixed], at("2027-03-28"))).toEqual([fixed]);
  });

  it("colours a place by its best kind of tree, since one kind in full bloom is reason enough to go even while another is over", () => {
    const reports = [report({ variety: "河津桜", stage: "over", words: "終わり" }), report({ variety: "ソメイヨシノ", stage: "peak", words: "満開" })];
    expect(currentBloom(reports, "a", at("2027-03-28"))?.words).toBe("満開");
  });

  it("says nothing for a place without a report of its own, instead of guessing from a place nearby", () => {
    expect(currentBloom([report({ spot: "b" })], "a", at("2027-03-28"))).toBeNull();
  });

  it("calls each stage by words of its own, so the names on the map and the legend tell the states apart without the colours", () => {
    const labels = Object.values(BLOOM_STAGES).map((stage) => stage.label);
    expect(new Set(labels).size).toBe(labels.length);
  });
});

const OFFICIAL_HOSTS = ["www.city.tsuchiura.lg.jp", "www.city.ryugasaki.ibaraki.jp", "www.city.toride.ibaraki.jp", "www.shimotsuma-kankou.jp", "umematsuri.jp"];

describe("bloom reports on file", () => {
  it.each(SEASON_GUIDES.map((guide) => [guide.slug, guide] as const))("%s: each names a place on the page, a real date and a page of the city, the tourist office or the festival that saw the trees", (slug, guide) => {
    for (const { spot, date, words, source: from } of BLOOM_REPORTS[slug] ?? []) {
      expect(guide.spots.map((s) => s.id), spot).toContain(spot);
      expect(new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10)).toBe(date);
      expect(words).not.toBe("");
      expect(OFFICIAL_HOSTS, from.url).toContain(new URL(from.url).host);
    }
  });
});
