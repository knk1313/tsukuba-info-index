import { describe, expect, it } from "vitest";
import { eventHeading, placeHeading } from "./metadata";

const ALL = { hours: "9:00〜17:00", closed: "月曜日", fee: "無料", reservation: "窓口", parking: "yes" };
const place = (name: string, city: string | null, facts: object = ALL) => placeHeading({ name, city, hours: null, ...facts });
const event = (name: string, city: string | null, startsOn: string | null, endsOn = startsOn, ended = false) => eventHeading({ name, city, startsOn, endsOn, ended });
const width = (text: string) => [...text].reduce((sum, char) => sum + (/[ -~]/.test(char) ? 0.5 : 1), 0);

const PLACES: [string, string][] = [
  ["高崎サッカー場", "つくば市"],
  ["さくら運動公園 テニスコート", "つくば市"],
  ["川口運動公園（陸上競技場）", "土浦市"],
  ["茎崎運動公園 野球場・多目的広場", "つくば市"],
  ["つくば市立中央図書館", "つくば市"],
  ["土浦市立図書館 学習室（アルカス土浦）", "土浦市"],
  ["龍ケ崎市立中央図書館 学習室・学習スペース", "龍ケ崎市"],
  ["豊里ゆかりの森テニスコート", "つくば市"],
  ["水郷テニスコート（霞ヶ浦総合公園内）", "土浦市"],
  ["上高津貝塚ふるさと歴史の広場（考古資料館）", "土浦市"],
  ["セキショウ・チャレンジスタジアム(フットボールスタジアムつくば)", "つくば市"],
  ["つくばスタートアップパーク コワーキングスペース", "つくば市"],
  ["たつのこ図書館（北竜台分館） テレワークスペース", "龍ケ崎市"],
  ["守谷市民交流プラザ", "守谷市"],
  ["松ケ丘公園テニスコート", "守谷市"],
];

const EVENTS: [string, string, string, string][] = [
  ["二十歳のつどい（成人式）", "牛久市", "2027-01-10", "2027-01-10"],
  ["第49回牛久シティマラソン", "牛久市", "2027-01-11", "2027-01-11"],
  ["野鳥写真展", "牛久市", "2027-01-09", "2027-01-09"],
  ["ひたち野うしくウインターイルミネーション2026", "牛久市", "2026-11-21", "2027-02-28"],
  ["みんなのほっと! 駅前イルミネーション2026", "つくば市", "2026-11-28", "2027-02-26"],
  ["筑波大学管弦楽団プロムナードコンサート2027", "つくば市", "2027-01-15", "2027-01-15"],
  ["令和9年つくば市二十歳の集い（成人式）", "つくば市", "2027-01-10", "2027-01-10"],
  ["つくば市文化協会 第35回芸術展", "つくば市", "2027-01-19", "2027-01-24"],
  ["お蚕さんがつなぐつくばの物語", "つくば市", "2027-01-31", "2027-01-31"],
];

describe("titles that fit in a search result", () => {
  it("do not change at all up to 32 full-width characters before the site name, where a half-width one counts as half", () => {
    const fitting = { places: 0, events: 0 };
    for (const [name, city] of PLACES) {
      const plain = `${name}（${city}）の利用時間・休み・料金`;
      if (width(plain) > 32) continue;
      fitting.places += 1;
      expect(place(name, city)).toBe(plain);
    }
    for (const [name, city, from, to] of EVENTS) {
      const day = (date: string, withYear: boolean) => `${withYear ? `${date.slice(0, 4)}/` : ""}${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;
      const year = !name.includes(from.slice(0, 4));
      const span = from === to ? day(from, year) : `${day(from, year)}〜${day(to, year && from.slice(0, 4) !== to.slice(0, 4))}`;
      const plain = `${name}（${city}・${span}）`;
      if (width(plain) > 32) continue;
      fitting.events += 1;
      expect(event(name, city, from, to)).toBe(plain);
    }
    expect(fitting).toEqual({ places: 7, events: 7 });
  });

  it("are left alone at exactly 32 and shortened from the next half character on", () => {
    const name = "あ".repeat(15);
    expect(place(name, "つくば市")).toBe(`${name}（つくば市）の利用時間・休み・料金`);
    expect(width(place(name, "つくば市"))).toBe(32);
    expect(place(`${name}a`, "つくば市")).toBe(`${name}a（つくば市）の利用時間・休み`);
  });
});

describe("titles too long for a search result", () => {
  it.each([
    ["土浦市立図書館 学習室（アルカス土浦）", "土浦市", "土浦市立図書館 学習室（アルカス土浦）の利用時間・休み・料金"],
    ["龍ヶ崎市立中央図書館 学習室・学習スペース", "龍ケ崎市", "龍ヶ崎市立中央図書館 学習室・学習スペースの利用時間・休み・料金"],
    ["土浦市立図書館 新治地区分館（新治地区公民館内）", "土浦市", "土浦市立図書館 新治地区分館（新治地区公民館内）の利用時間・休み"],
  ])("of a place first drop the city that its name already says, and then facts: %s", (name, city, expected) => {
    expect(place(name, city)).toBe(expected);
    expect(width(expected)).toBeLessThanOrEqual(32);
  });

  it.each([
    ["茎崎運動公園 野球場・多目的広場", "つくば市", "茎崎運動公園 野球場・多目的広場（つくば市）の利用時間・休み"],
    ["上高津貝塚ふるさと歴史の広場（考古資料館）", "土浦市", "上高津貝塚ふるさと歴史の広場（考古資料館）（土浦市）の利用時間"],
  ])("of a place keep a city that the name does not say, since places of the same name stand in several cities: %s", (name, city, expected) => {
    expect(place(name, city)).toBe(expected);
  });

  it("of a place keep two facts when the name alone fills the space, since the title is cut either way and a search still reads the rest, and add none that is not known", () => {
    const name = "セキショウ・チャレンジスタジアム(フットボールスタジアムつくば)";
    expect(place(name, "つくば市")).toBe(`${name}（つくば市）の利用時間・休み`);
    expect(place(name, "つくば市", { parking: "yes" })).toBe(`${name}（つくば市）の駐車場`);
    expect(place(name, "つくば市", {})).toBe(`${name}（つくば市）`);
  });

  it("of a place drop 料金 first and then 休み, and hold on to 予約 and 駐車場, since people type those two after the name of a place, and never shrink below one fact", () => {
    const name = "茎崎運動公園 野球場・多目的広場";
    const { hours, closed, fee, reservation, parking } = ALL;
    expect(place(name, "つくば市", { hours, closed, reservation })).toBe(`${name}（つくば市）の利用時間・予約`);
    expect(place(name, "つくば市", { hours, fee, reservation })).toBe(`${name}（つくば市）の利用時間・予約`);
    expect(place(name, "つくば市", { hours, closed, parking })).toBe(`${name}（つくば市）の利用時間・駐車場`);
    expect(place(`${name}（南側）`, "つくば市", { closed, reservation, parking })).toBe(`${name}（南側）（つくば市）の予約`);
    expect(place(`${name}（南側入口）`, "つくば市", { closed, fee })).toBe(`${name}（南側入口）（つくば市）の休み`);
  });

  it("of a place do not end with 駐車場 as the only fact, since a museum would then read like a car park", () => {
    const center = "ホーミックふれあい公園 ネイチャーセンター";
    const { closed, fee, reservation, parking } = ALL;
    expect(place(center, "下妻市", { closed, fee, parking })).toBe(`${center}（下妻市）の休み`);
    expect(place(`${center}A`, "下妻市", { reservation, parking })).toBe(`${center}A（下妻市）の予約`);
  });

  it("of an event drop the city that its name already says, and leave the date where it is when that is enough", () => {
    expect(event("令和8年度つくば市民芸術祭 コンサートと展示", "つくば市", "2027-01-19", "2027-01-24")).toBe(
      "令和8年度つくば市民芸術祭 コンサートと展示（2027/1/19〜1/24）",
    );
  });

  it("of an event put the date first when the name pushes it out of sight, since the date tells whether the event is still to come", () => {
    const course = "第10回土曜講座 「茨城県立笠間陶芸大学校10周年記念展 笠間陶芸大学校の10年と現代陶芸」";
    expect(event(course, "つくば市", "2027-01-09")).toBe(`【2027/1/9】${course}（つくば市）`);
    expect(event("2026年度第31回全日本ラート競技選手権大会 日本代表選手選考会（決勝）", "つくば市", "2027-02-21")).toBe(
      "【2027/2/21】2026年度第31回全日本ラート競技選手権大会 日本代表選手選考会（決勝）（つくば市）",
    );
    expect(event("ひたち野うしくウインターイルミネーション2026", "牛久市", "2026-11-21", "2027-02-28")).toBe(
      "【11/21〜2/28】ひたち野うしくウインターイルミネーション2026（牛久市）",
    );
    expect(event(course, "つくば市", "2026-11-28", "2026-12-20", true)).toBe(`【2026/12/20終了】${course}（つくば市）`);
  });

  it("of a park drop its last facility before 駐車場 when the name is long, since the page is already found by that word", () => {
    const facts = { ...ALL, facilities: "テニスコート8面（照明30分220円）、野球場、多目的広場" };
    expect(place("茎崎運動公園", "つくば市", facts)).toBe("茎崎運動公園（つくば市）のテニスコート・野球場・駐車場");
    const long = "湖を望む霞ヶ浦総合運動公園";
    expect(place(long, "土浦市", facts)).toBe(`${long}（土浦市）のテニスコート・駐車場`);
  });

  it("of a sports facility drop 休み before 予約, and keep 予約 even when the name alone fills the space", () => {
    const sports = { ...ALL, categorySlug: "sports" };
    expect(place("水郷テニスコート（霞ヶ浦総合公園内）", "土浦市", sports)).toBe("水郷テニスコート（霞ヶ浦総合公園内）（土浦市）の利用時間・予約");
    const stadium = "セキショウ・チャレンジスタジアム(フットボールスタジアムつくば)";
    expect(place(stadium, "つくば市", sports)).toBe(`${stadium}（つくば市）の利用時間・予約`);
  });

  it("of an event leave the city out of a title that starts with the date when the name already says it", () => {
    const talk = "つくば給食はかせ×ライブラリーピクニックinつくば市立中央図書館";
    expect(event(talk, "つくば市", "2027-01-10")).toBe(`【2027/1/10】${talk}`);
  });

  it("of an event without a date to show, as when it is cancelled, have only the city to drop", () => {
    const long = "令和8年度男女共同参画推進講演会 子どもとジェンダーを考える 子育てを見つめ直すヒント";
    expect(event(long, "下妻市", null)).toBe(`${long}（下妻市）`);
    expect(event(`下妻市${long}`, "下妻市", null)).toBe(`下妻市${long}`);
  });

  it("never cut the name itself, since people search for it as it is", () => {
    for (const [name, city] of PLACES) expect(place(name, city)).toContain(name);
    for (const [name, city, from, to] of EVENTS) expect(event(name, city, from, to)).toContain(name);
  });
});
