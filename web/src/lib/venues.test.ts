import { describe, expect, it } from "vitest";
import type { EventRow } from "./search/mappers";
import repository from "./search/repository.ts?raw";
import { venuesOf, type EventPlace } from "./venues";

let serial = 0;
const row = (venue_name: string | null, over: Partial<EventRow> = {}): EventRow => ({
  public_id: `e${(serial += 1)}`, name: "催し", city_name: "牛久市", category_name: null, venue_name, is_free: null, fee_text: null, event_status: "scheduled",
  next_starts_on: "2027-01-10", next_ends_on: "2027-01-10", next_start_time: null, next_end_time: null, audiences: null, last_verified_at: null, source_names: null, total_count: 1, ...over,
});
const now = new Date("2026-12-28T12:00:00+09:00");
const venues = (rows: EventRow[], city = "牛久市", places: EventPlace[] = []) =>
  venuesOf(rows, places, city, now).map((venue) => [venue.name, venue.events.length]);
const named = (names: (string | null)[], city?: string) => venues(names.map((name) => row(name)), city);

describe("the venues of a city that have events", () => {
  it("are those with two or more coming events, the one with the most first and then in the order of their events", () => {
    expect(named(["牛久自然観察の森", "エスカードホール", "牛久大仏", "エスカードホール", "牛久自然観察の森", "牛久自然観察の森"])).toEqual([
      ["牛久自然観察の森", 3],
      ["エスカードホール", 2],
    ]);
    expect(named(["牛久大仏", null])).toEqual([]);
  });

  it("put the rooms of one building together, since events write 会場 with the room, the floor or a note in many ways", () => {
    expect(
      named(["中央生涯学習センター 大講座室", "中央生涯学習センター　視聴覚室", "牛久市中央生涯学習センター　文化ホール", "中央生涯学習センター駐車場"]),
    ).toEqual([["牛久市中央生涯学習センター", 4]]);
    expect(named(["本郷ふれあいセンター　多目的ホール（先着250席）", "本郷ふれあいセンター多目的ホール", "本郷ふれあいセンター"], "阿見町")).toEqual([["本郷ふれあいセンター", 3]]);
    expect(named(["下妻市立図書館 2階 映像ホール", "図書館 2階 映像ホール"], "下妻市")).toEqual([["下妻市立図書館", 2]]);
    expect(named(["つくばアートスタジオたみやま 2F ギャラリー", "ＴＮＫスタジオ", "TNKスタジオ（つくば市東光台）"], "つくば市")).toEqual([["TNKスタジオ", 2]]);
  });

  it("keep two buildings apart although their names look alike", () => {
    expect(named(["中央生涯学習センター", "中央生涯学習センター", "エスカード生涯学習センター", "エスカード生涯学習センター"])).toEqual([
      ["中央生涯学習センター", 2],
      ["エスカード生涯学習センター", 2],
    ]);
    expect(named(["牛久市役所 会議室", "牛久市民体育館"])).toEqual([]);
    expect(named(["屋外ステージ1", "屋外ステージ10", "屋外ステージ12"])).toEqual([]);
  });

  it("keep a branch or an annex apart from the building it is named after, also when a space or a room stands around that word", () => {
    expect(named(["茎崎交流センター", "茎崎交流センター 会議室", "茎崎交流センター別館 多目的室", "茎崎交流センター 別館"], "つくば市")).toEqual([
      ["茎崎交流センター", 2],
      ["茎崎交流センター 別館", 2],
    ]);
    expect(named(["土浦市立図書館", "土浦市立図書館 都和分館"], "土浦市")).toEqual([]);
  });

  it("are one venue whether or not 茨城県 or the city stands before the name, and whether ヶ or ケ is written, but the library of the prefecture is not the one of the city", () => {
    expect(named(["茨城県つくば美術館", "つくば美術館2階 講座室"], "つくば市")).toEqual([["茨城県つくば美術館", 2]]);
    expect(named(["つくば市 ノバホール", "ノバホール 小ホール"], "つくば市")).toEqual([["ノバホール", 2]]);
    expect(named(["霞ヶ浦総合公園", "霞ケ浦総合公園 芝生広場"], "土浦市")).toEqual([["霞ヶ浦総合公園", 2]]);
    expect(named(["龍ヶ崎市文化会館", "文化会館"], "龍ケ崎市")).toEqual([["龍ヶ崎市文化会館", 2]]);
    expect(named(["茨城県立図書館", "水戸市立図書館"], "水戸市")).toEqual([]);
  });

  it("leave out what is no single building to go to: the city alone, several places at once, all places, or online", () => {
    for (const name of ["牛久市", "(1)大穂交流センター (2)みどりのプール", "①図書館②公民館", "市民会館（式典）、緑地運動公園（演技）", "博物館 / 図書館", "取手図書館／戸頭公民館図書室", "市内各所", "オンライン", "あみ・バース空間（オンライン）"]) {
      expect(named([name, name]), name).toEqual([]);
    }
  });

  it("leave out a floor or 当館 written without its building, and do not count two places joined by ・ for the first of them", () => {
    for (const name of ["1F センターコート", "2 階 多目的室", "当館 視聴覚ホール"]) expect(named([name, name]), name).toEqual([]);
    expect(named(["筑波山ケーブルカー", "筑波山ケーブルカー・筑波山ロープウェイ"])).toEqual([]);
  });

  it("count an event once when it moved to the next page of the list between two reads", () => {
    const moved = row("エスカードホール");
    expect(venues([moved, { ...moved }])).toEqual([]);
  });

  it("do not count an event that is cancelled, put off or already over today, since nobody can go", () => {
    const at = (over: Partial<EventRow>) => row("エスカードホール", over);
    const over = { next_starts_on: "2026-12-28", next_ends_on: "2026-12-28", next_start_time: "09:00:00", next_end_time: "10:00:00" };
    expect(venues([at({}), at({ event_status: "cancelled" }), at({ event_status: "postponed" }), at(over)])).toEqual([]);
  });

  it("take the name and the page of the place where events are linked to one, together with events whose venue begins with that name but has no link", () => {
    const rows = [row("つくばカピオ ホール"), row("つくばカピオアリーナ"), row("カピオの別名"), row("つくばカピオ")];
    const place = { public_id: "cap", kind: "facility", name: "つくばカピオ" };
    const links = [rows[0], rows[2]].map(({ public_id }) => ({ event_id: public_id, place }));
    expect(venuesOf(rows, links, "つくば市", now)).toEqual([{ name: "つくばカピオ", place, events: rows }]);
  });

  it("put an event without a link into the linked place with the longest matching name, so a gym in a park is not counted for the park", () => {
    const rows = [row("常総運動公園"), row("常総運動公園 総合体育館"), row("常総運動公園総合体育館アリーナ"), row("常総運動公園総合体育館")];
    const place = (public_id: string, name: string) => ({ public_id, kind: "facility", name });
    const links = [
      { event_id: rows[0].public_id, place: place("park", "常総運動公園") },
      { event_id: rows[1].public_id, place: place("gym", "常総運動公園総合体育館") },
    ];
    expect(venues(rows, "守谷市", links)).toEqual([["常総運動公園総合体育館", 3]]);
  });

  it("keep two linked places apart even when one name begins with the other", () => {
    const rows = [row("a"), row("b"), row("c"), row("d")];
    const place = (public_id: string, name: string) => ({ public_id, kind: "facility", name });
    const links = rows.map(({ public_id }, i) => ({ event_id: public_id, place: i < 2 ? place("lib", "土浦市立図書館") : place("branch", "土浦市立図書館 都和分館") }));
    expect(venues(rows, "土浦市", links)).toEqual([["土浦市立図書館", 2], ["土浦市立図書館 都和分館", 2]]);
  });
});

describe("reading the places of a city's events", () => {
  it("asks only for the public id, kind and name, which anyone may read already, so no function is added to the database", () => {
    const code = repository.slice(repository.indexOf("async function loadEventPlaces"));
    expect(code).toContain('.select("public_id, cities!inner(slug), events!inner(places!inner(entities!inner(public_id, kind, name)))")');
    expect(code).toContain('.in("status", ["published", "stale"])');
    expect(code).toContain('.eq("cities.slug", city)');
  });

  it("reads on after 1000 rows, the most the database gives at once, in a fixed order, since ended events stay among a city's rows and would push out the links of coming ones", () => {
    const code = repository.slice(repository.indexOf("async function loadEventPlaces"), repository.indexOf("async function closuresToday"));
    expect(code).toContain("pageSize = 1000");
    expect(code).toMatch(/\.order\("public_id"\)\s*\.range\(from, from \+ pageSize - 1\)/);
    expect(code).toContain("if (rows.length < pageSize) return all;");
  });

  it("falls back to no links when that read fails, so the venues still show by their names", () => {
    expect(repository).toMatch(/export async function eventPlaces[^}]*try \{[^}]*loadEventPlaces\(city\)[\s\S]*?unstable_rethrow\(error\);[\s\S]*?return \[\];/);
  });
});
