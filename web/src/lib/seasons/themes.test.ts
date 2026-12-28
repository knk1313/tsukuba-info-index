import { describe, expect, it } from "vitest";
import type { EventRow } from "../search/mappers";
import { SEASON_THEMES, loadSeasonThemes } from "./themes";

const row = (public_id: string, name: string, next_starts_on: string, next_ends_on = next_starts_on) => ({ public_id, name, next_starts_on, next_ends_on }) as EventRow;
const from = (rows: EventRow[]) => async (word: string) => ({ items: rows.filter((r) => r.name.includes(word)) });

describe("season themes", () => {
  it("shows a theme only while an event of it is coming, so no heading stands without content", async () => {
    const shown = await loadSeasonThemes(from([row("a", "小田地区どんど焼き", "2027-01-16")]));
    expect(shown.map(({ theme, events }) => [theme.name, events.length])).toEqual([["どんど焼き", 1]]);
    await expect(loadSeasonThemes(from([]))).resolves.toEqual([]);
  });

  it("puts first the theme whose event ends soonest, so the first shrine visit comes before an illumination that started a month earlier but goes on", async () => {
    const shown = await loadSeasonThemes(from([
      row("a", "駅前イルミネーション", "2026-11-21", "2027-02-28"),
      row("b", "牛久大仏 初詣「修正会」", "2026-12-31"),
      row("c", "金村別雷神社節分祭", "2027-02-11"),
    ]));
    expect(shown.map(({ theme }) => theme.name)).toEqual(["初詣と初日の出", "節分", "イルミネーション"]);
  });

  it("catches the names the events of the New Year really have, since shrines, temples and the mountain each call them differently", async () => {
    const names = ["一言主神社 新年祈祷", "良明日神社 新春絵馬掛け", "イーアスつくば 鏡開き・ふるまい甘酒", "筑波山ケーブルカー・ロープウェイ 2027年元旦 初日の出早朝運転", "筑波山 コマ展望台 2027年元旦早朝の屋上開放", "板橋不動尊 お正月の護摩祈祷", "牛久大仏 初詣「修正会」"];
    const [first] = await loadSeasonThemes(from(names.map((name, i) => row(`${i}`, name, "2027-01-01"))));
    expect(first.theme.name).toBe("初詣と初日の出");
    expect(first.events.map((e) => e.name).sort()).toEqual([...names].sort());
  });

  it("counts the winter festival of Tsuchiura as an illumination, which its name does not say", async () => {
    const [shown] = await loadSeasonThemes(from([row("a", "第34回土浦ウインターフェスティバル", "2026-11-30", "2027-01-31")]));
    expect(shown.theme.name).toBe("イルミネーション");
  });

  it("does not take the cable car named もみじ号, or a card-making class about beans, for an autumn or a 節分 event", async () => {
    await expect(loadSeasonThemes(from([
      row("a", "5代目ケーブルカーラストラン記念特別イベント【ありがとう、わかば号・もみじ号】", "2027-01-09"),
      row("b", "とびだす！カード作り「つくぞうつくるぞう！」 テーマ：豆まき", "2027-01-16"),
    ]))).resolves.toEqual([]);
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
