import { afterEach, describe, expect, it, vi } from "vitest";
import { SEASON_GUIDES, type SeasonGuide } from ".";
import { loadBloomReports, toBloomReports, type BloomReportRow } from "./bloom-store";

vi.mock("./bloom-reports", () => ({
  BLOOM_REPORTS: { sakura: [{ spot: "hannyain", date: "2027-03-26", stage: "peak", words: "満開", source: { name: "手で足した記録", url: "https://example.com/hand" } }] },
}));

const sakura = SEASON_GUIDES.find((guide) => guide.slug === "sakura") as SeasonGuide;
const now = new Date("2027-03-27T00:30:00+09:00");
const row = (over: Partial<BloomReportRow> = {}): BloomReportRow => ({
  spot: "hannyain",
  variety: null,
  observed_on: "2027-03-26",
  stage: "opening",
  words: "3分咲き",
  source_url: "https://example.com/city",
  sources: { name: "龍ケ崎市「市内の桜 開花情報」" },
  ...over,
});

afterEach(() => vi.restoreAllMocks());

describe("bloom reports read every day", () => {
  it("shows a saved report with the name and the page of the city that published it", () => {
    expect(toBloomReports([row({ variety: "枝垂れ桜" })], sakura)).toEqual([
      {
        spot: "hannyain",
        date: "2027-03-26",
        stage: "opening",
        words: "3分咲き",
        variety: "枝垂れ桜",
        source: { name: "龍ケ崎市「市内の桜 開花情報」", url: "https://example.com/city" },
      },
    ]);
  });

  it("leaves out a place or a stage that the page does not have, since the map would have no pin or colour for it", () => {
    expect(toBloomReports([row({ spot: "removed-park" }), row({ stage: "half" }), row({ sources: null })], sakura)).toEqual([]);
  });

  it("asks only for the days that can still count as the current state, by the date in Japan", async () => {
    const read = vi.fn(async () => []);
    await loadBloomReports(sakura, now, read);
    expect(read).toHaveBeenCalledWith("sakura", "2027-03-20");
  });

  it("puts reports added by hand after the saved ones, so a correction of the same day wins", async () => {
    const reports = await loadBloomReports(sakura, now, async () => [row()]);
    expect(reports.map(({ words }) => words)).toEqual(["3分咲き", "満開"]);
  });

  it("still shows the page, with the reports added by hand, when the saved ones cannot be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const reports = await loadBloomReports(sakura, now, async () => Promise.reject(new Error("no table")));
    expect(reports.map(({ words }) => words)).toEqual(["満開"]);
    expect(log).toHaveBeenCalledOnce();
  });
});
