import { describe, expect, it } from "vitest";
import seed from "../../../../supabase/seed.sql?raw";
import type { EventRow } from "../search/mappers";
import {
  SEASON_GUIDES,
  festivalSchedule,
  nightSpots,
  promotedGuides,
  regionSeasonLinks,
  loadSeasonEvents,
  seasonHeading,
  seasonSources,
  seasonTitle,
  spotsByCity,
  type Festival,
  type SeasonGuide,
} from ".";
import { SEASON_CITIES } from "./cities";

const at = (day: string) => new Date(`${day}T12:00:00+09:00`);
const ume = SEASON_GUIDES.find((g) => g.slug === "ume") as SeasonGuide;
const CHECKED = "2026-12-28T09:30:00+09:00";

const festival = (over: Partial<Festival> = {}): Festival => ({
  name: "花まつり",
  place: "公園",
  next: { startsOn: "2027-02-06", endsOn: "2027-03-07" },
  last: { startsOn: "2026-02-07", endsOn: "2026-03-15" },
  official: { name: "主催者", url: "https://example.com/" },
  facts: [],
  ...over,
});

describe("festival dates", () => {
  it("shows the announced period with weekdays until its last day is over in Japan", () => {
    const text = "2027年2月6日(土)〜3月7日(日)";
    expect(festivalSchedule(festival(), CHECKED, at("2026-12-28"))).toEqual({ announced: true, text });
    expect(festivalSchedule(festival(), CHECKED, new Date("2027-03-07T23:59:00+09:00")).announced).toBe(true);
    expect(festivalSchedule(festival(), CHECKED, new Date("2027-03-08T00:00:00+09:00")).announced).toBe(false);
  });

  it("names a one-day festival by its day alone", () => {
    const day = { startsOn: "2027-03-27", endsOn: "2027-03-27" };
    expect(festivalSchedule(festival({ next: day }), CHECKED, at("2027-01-05")).text).toBe("2027年3月27日(土)");
  });

  it("says that nothing is announced, as of the day it was checked, and gives the latest known dates with their year rather than as 前回, so the line stays true even if a festival comes and goes before anyone looks again", () => {
    expect(festivalSchedule(festival({ next: null }), CHECKED, at("2027-01-05"))).toEqual({
      announced: false,
      text: "次の日程は未発表です（2026/12/28時点）。2026年は2月7日(土)〜3月15日(日)でした",
    });
  });

  it("after the festival, gives its dates in the past tense and does not claim that the next is unannounced, since nobody has looked since", () => {
    expect(festivalSchedule(festival(), CHECKED, at("2027-04-01")).text).toBe(
      "次の日程はまだ載せていません。2027年は2月6日(土)〜3月7日(日)でした",
    );
  });
});

describe("season page heading", () => {
  it("carries the festival and its year only while the festival is still to come or under way, so the page stays right next year without an edit", () => {
    expect(seasonHeading(ume, at("2027-03-07"))).toContain("2027");
    expect(seasonTitle(ume, at("2027-03-07"))).toContain("2027");
    expect(seasonHeading(ume, at("2027-03-08"))).not.toMatch(/20\d\d/);
    expect(seasonTitle(ume, at("2027-03-08"))).not.toMatch(/20\d\d/);
  });

  it("repeats in the title exactly the dates that the festival has in the data", () => {
    const { startsOn, endsOn } = ume.festivals[0].next!;
    const short = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
    expect(ume.title.withFestival).toContain(`${startsOn.slice(0, 4)}（${short(startsOn)}〜${short(endsOn)}）`);
  });

  it("puts no year in the parts that never change: the description, the lead, the plain heading and the link label", () => {
    for (const guide of SEASON_GUIDES) {
      for (const text of [guide.description, guide.lead, guide.heading.plain, guide.title.plain, guide.linkLabel]) expect(text).not.toMatch(/20\d\d/);
    }
  });
});

describe.each(SEASON_GUIDES.map((guide) => [guide.slug, guide] as const))("the %s guide", (_slug, guide) => {
  it("covers only the municipalities this site covers, under the same slugs as the region pages, so #tsukuba on the page matches /areas/tsukuba", () => {
    for (const { slug, name } of SEASON_CITIES) expect(seed).toContain(`('${slug}', '${name}'`);
    const known = SEASON_CITIES.map((c) => c.slug) as string[];
    for (const spot of guide.spots) expect(known, spot.name).toContain(spot.city);
    expect(spotsByCity(guide).flatMap((c) => c.spots)).toHaveLength(guide.spots.length);
  });

  it("gives each place its own id, distinct from the municipality anchors", () => {
    const ids = [...guide.spots.map((s) => s.id), ...SEASON_CITIES.map((c) => c.slug)];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("sends people to an official page over https for each place and festival, never to a file, since Tsuchiura forbids direct links to its files", () => {
    for (const { name, url } of [...guide.spots, ...guide.festivals].map((x) => x.official)) {
      expect(url, name).toMatch(/^https:\/\//);
      expect(url, name).not.toMatch(/\.pdf$/);
    }
    for (const { url } of seasonSources(guide)) if (url?.includes("tsuchiura.lg.jp")) expect(url).not.toMatch(/\.(pdf|jpe?g|png)$/);
  });

  it("uses none of the sites that docs/data-sources.md rules out", () => {
    for (const { url } of seasonSources(guide)) expect(url ?? "").not.toMatch(/ttca\.jp|ibarakiguide\.jp|tsukubamirai|tsukuba\.ac\.jp/);
  });

  it("names the year of every record or past announcement, so an old date is never read as this year's", () => {
    const facts = guide.spots.flatMap((spot) => spot.facts.map((fact) => ({ spot: spot.name, ...fact })));
    for (const { spot, term, value } of facts) {
      if (/満開|\d{1,2}\/\d{1,2}(?!\d)/.test(value) || term === "夜桜") expect(value, `${spot} ${term}`).toMatch(/20\d\d年/);
    }
  });

  it("leaves out what is unknown instead of writing 不明 or an empty value", () => {
    for (const fact of [...guide.spots, ...guide.festivals].flatMap((x) => x.facts)) {
      expect(fact.value.trim()).not.toBe("");
      expect(fact.value).not.toMatch(/不明|記載なし/);
    }
  });

  it("links a place to its own page on this site by a well-formed path", () => {
    for (const spot of guide.spots) if (spot.detail) expect(spot.detail).toMatch(/^\/(spots|facilities)\/[0-9a-f]{10}$/);
  });
});

describe("where the guides are linked from", () => {
  it("offers a guide at the top page only around its season, by the date in Japan", () => {
    const promoted = (day: string) => promotedGuides(new Date(`${day}+09:00`), [ume]).map((g) => g.slug);
    expect(promoted("2026-12-31T23:59:00")).toEqual([]);
    expect(promoted("2027-01-01T00:00:00")).toEqual(["ume"]);
    expect(promoted("2027-03-15T23:59:00")).toEqual(["ume"]);
    expect(promoted("2027-03-16T00:00:00")).toEqual([]);
  });

  it("links a municipality's page to its own part of the guide, and not at all where the guide has no place", () => {
    expect(regionSeasonLinks("tsukuba", [ume])).toEqual([{ label: "つくば市の梅の名所（2か所）", href: "/seasons/ume#tsukuba" }]);
    expect(regionSeasonLinks("moriya", [ume])).toEqual([]);
    expect(regionSeasonLinks("kenkyu-gakuen", [ume])).toEqual([]);
  });
});

describe("the cherry blossom guide", () => {
  const sakura = SEASON_GUIDES.find((g) => g.slug === "sakura") as SeasonGuide;

  it("states in its heading, title and description the number of places it really lists", () => {
    for (const text of [sakura.heading.plain, sakura.title.plain, sakura.description]) expect(text).toContain(`${sakura.spots.length}か所`);
  });

  it("gives a place that is also in another guide the same name and address, so a correction to one is not forgotten in the other", () => {
    const shared = sakura.spots.flatMap((spot) => ume.spots.filter((other) => other.id === spot.id).map((other) => [spot, other]));
    expect(shared.length).toBeGreaterThan(0);
    for (const [a, b] of shared) expect([a.name, a.city, a.address]).toEqual([b.name, b.city, b.address]);
  });

  it("gathers the places lit up at night with the year each was lit, since no lighting of the coming spring is announced yet", () => {
    const night = nightSpots(sakura);
    expect(night.length).toBeGreaterThan(5);
    for (const { value } of night) expect(value).toMatch(/^20\d\d年/);
    expect(night.find((spot) => spot.id === "kijo-park")).toEqual({ id: "kijo-park", name: "亀城公園", city: "土浦市", value: "2026年は18:00〜22:00（咲いている間）" });
  });

  it("gives no number of trees for 砂沼, since Shimotsuma says that felling has reduced the often quoted 1,000", () => {
    const sanuma = sakura.spots.find((spot) => spot.id === "sanuma");
    expect(sanuma?.facts.map((fact) => fact.term)).not.toContain("本数");
  });
});

describe("events shown on a season page", () => {
  const row = (public_id: string, name: string, next_starts_on: string): EventRow => ({
    public_id, name, city_name: null, category_name: null, venue_name: null, is_free: null, fee_text: null, event_status: "scheduled",
    next_starts_on, next_ends_on: next_starts_on, next_start_time: null, next_end_time: null, audiences: null, last_verified_at: null, source_names: null, total_count: 1,
  });

  it("keeps events whose name has the festival word, since the search also matches a venue or a summary, once each and earliest first", async () => {
    const later = row("b", "第54回筑波山梅まつり", "2027-02-06");
    const sooner = row("a", "梅まつり前夜祭", "2027-02-05");
    const found: Record<string, EventRow[]> = { 梅: [later, row("c", "梅園公園の清掃", "2027-02-01")], 梅まつり: [later, sooner] };
    const rows = await loadSeasonEvents({ eventWords: ["梅まつり"] }, async (word) => ({ items: [...found[word], ...found["梅"]] }));
    expect(rows.map((r) => r.public_id)).toEqual(["a", "b"]);
  });

  it("goes on without event cards when the database cannot be read, since the page itself needs no database and must not stop the whole build", async () => {
    const event = row("a", "梅まつり", "2027-02-05");
    await expect(loadSeasonEvents({ eventWords: ["梅まつり", "観梅"] }, async (word) => (word === "観梅" ? Promise.reject(new Error("503")) : { items: [event] }))).resolves.toEqual([event]);
    await expect(loadSeasonEvents(ume, () => Promise.reject(new Error("503")))).resolves.toEqual([]);
  });
});
