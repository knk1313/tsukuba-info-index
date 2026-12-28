import { describe, expect, it, vi } from "vitest";
import type { EventRow } from "../search/mappers";
import { SEASON_THEMES, loadSeasonThemes } from "./themes";

const row = (public_id: string, name: string, next_starts_on: string, next_ends_on = next_starts_on) => ({ public_id, name, next_starts_on, next_ends_on, next_start_time: null, next_end_time: null, event_status: "scheduled" }) as EventRow;
const from = (rows: EventRow[]) => async (word: string) => ({ items: rows.filter((r) => r.name.includes(word)) });

const now = new Date("2026-12-28T12:00:00+09:00");
const load = (search: Parameters<typeof loadSeasonThemes>[0], at = now) => loadSeasonThemes(search, at);

describe("season themes", () => {
  it("shows a theme only while an event of it is coming, so no heading stands without content", async () => {
    const shown = await load(from([row("a", "小田地区どんど焼き", "2027-01-16")]));
    expect(shown.map(({ theme, events }) => [theme.name, events.length])).toEqual([["どんど焼き", 1]]);
    await expect(load(from([]))).resolves.toEqual([]);
  });

  it("puts first the theme whose event ends soonest, so the first shrine visit comes before an illumination that started a month earlier but goes on", async () => {
    const shown = await load(from([
      row("a", "駅前イルミネーション", "2026-11-21", "2027-02-28"),
      row("b", "牛久大仏 初詣「修正会」", "2026-12-31"),
      row("c", "金村別雷神社節分祭", "2027-02-11"),
    ]));
    expect(shown.map(({ theme }) => theme.name)).toEqual(["初詣と初日の出", "節分", "イルミネーション"]);
  });

  it("catches the names the events of the New Year really have, since shrines, temples and the mountain each call them differently", async () => {
    const names = ["一言主神社 新年祈祷", "良明日神社 新春絵馬掛け", "イーアスつくば 鏡開き・ふるまい甘酒", "筑波山ケーブルカー・ロープウェイ 2027年元旦 初日の出早朝運転", "筑波山 コマ展望台 2027年元旦早朝の屋上開放", "板橋不動尊 お正月の護摩祈祷", "牛久大仏 初詣「修正会」"];
    const [first] = await load(from(names.map((name, i) => row(`${i}`, name, "2027-01-01"))));
    expect(first.theme.name).toBe("初詣と初日の出");
    expect(first.events.map((e) => e.name).sort()).toEqual([...names].sort());
  });

  it("counts the winter festival of Tsuchiura as an illumination, which its name does not say", async () => {
    const [shown] = await load(from([row("a", "第34回土浦ウインターフェスティバル", "2026-11-30", "2027-01-31")]));
    expect(shown.theme.name).toBe("イルミネーション");
  });

  it("does not take the cable car named もみじ号, or a card-making class about beans, for an autumn or a 節分 event", async () => {
    await expect(load(from([
      row("a", "5代目ケーブルカーラストラン記念特別イベント【ありがとう、わかば号・もみじ号】", "2027-01-09"),
      row("b", "とびだす！カード作り「つくぞうつくるぞう！」 テーマ：豆まき", "2027-01-16"),
    ]))).resolves.toEqual([]);
  });

  it("finds the autumn leaves of the mountain and the summer festival of the city by the names they go by", async () => {
    const shown = await load(from([row("a", "第5回筑波山もみじまつり", "2027-11-01"), row("b", "まつりつくば2027", "2027-08-21")]));
    expect(shown.map(({ theme }) => theme.name)).toEqual(["夏祭り・盆踊り", "紅葉"]);
  });

  it("does not take a show of Christmas roses, which bloom in February, or a prayer held all year for the season", async () => {
    await expect(load(from([row("a", "クリスマスローズ展", "2027-02-20"), row("b", "安産祈祷", "2027-06-01")]))).resolves.toEqual([]);
  });

  it("shows an event that is two things at once under both, since a reader may look for either", async () => {
    const shown = await load(from([row("a", "納涼花火大会", "2027-08-07")]));
    expect(shown.map(({ theme }) => theme.name)).toEqual(["夏祭り・盆踊り", "花火"]);
  });

  it("drops an event from the hour it is over, so the number at the top counts only what one can still go to", async () => {
    const deck = { ...row("a", "コマ展望台 元旦早朝の屋上開放", "2027-01-01"), next_start_time: "06:00:00", next_end_time: "07:30:00" };
    await expect(load(from([deck]), new Date("2027-01-01T07:00:00+09:00"))).resolves.toHaveLength(1);
    await expect(load(from([deck]), new Date("2027-01-01T08:00:00+09:00"))).resolves.toEqual([]);
  });

  it("puts events of the same day in the order they start, so the sunrise comes before noon", async () => {
    const at = (id: string, name: string, time: string) => ({ ...row(id, name, "2027-01-01"), next_start_time: time });
    const [shown] = await load(from([at("noon", "鏡開き", "11:00:00"), at("dawn", "初日の出早朝運転", "04:30:00")]));
    expect(shown.events.map((e) => e.public_id)).toEqual(["dawn", "noon"]);
  });

  it("goes on without themes when the database cannot be read, since the build must not stop, and leaves a record of the failure", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(load(() => Promise.reject(new Error("503")))).resolves.toEqual([]);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("covers the year, not only the winter, so the page does not run empty after spring", () => {
    expect(SEASON_THEMES.map((theme) => theme.name)).toEqual([
      "初詣と初日の出", "出初式", "どんど焼き", "イルミネーション", "節分", "ひなまつり", "鯉のぼり", "夏祭り・盆踊り", "花火", "紅葉", "クリスマス",
    ]);
  });

  it("gives each theme its own anchor, which the links at the top of the page use", () => {
    const slugs = SEASON_THEMES.map((theme) => theme.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z-]+$/);
  });
});
