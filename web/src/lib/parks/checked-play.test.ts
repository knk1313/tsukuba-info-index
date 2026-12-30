import { describe, expect, it } from "vitest";
import { CHECKED_PLAY, hasCheckedPlay, withCheckedPlay, type Evidence } from "./checked-play";
import type { Park, ParkFeature } from "./parks";

const sources = import.meta.glob<string>(["../../**/*.{ts,tsx}", "!../../**/*.test.{ts,tsx}"], { query: "?raw", import: "default", eager: true });

const park = (id: string, features: ParkFeature[] = [], name = "公園"): Park => ({
  id,
  name,
  city: { slug: "tsukuba", name: "つくば市" },
  address: null,
  point: null,
  approximate: false,
  features,
});
const named = (name: string) => CHECKED_PLAY.find((own) => own.name === name)!;
const kinds = (evidence: readonly Evidence[]) => evidence.map(({ kind }) => kind);
const NOT_PLAY = /健康遊具|鉄棒|バスケットゴール|アスレチックサーキット/;

describe("the play equipment and sandboxes of つくば市 checked by hand", () => {
  it("counts 遊具 only when a page of the park or the city's plan of 2025 names it, or when that plan says 遊具 and the list of 2018 names which, since 遊具 in the plan alone may be exercise equipment and the list alone is too old", () => {
    for (const { name, playground } of CHECKED_PLAY) {
      const found = kinds(playground);
      const named = found.includes("page") || found.includes("plan-item");
      expect(named || (found.includes("plan-type") && found.includes("list-2018")), name).toBe(true);
    }
  });

  it("counts 砂場 only when the plan of 2025 lists the sandbox itself, so the parks where only the list of 2018 or one sentence of the page speaks of one stay unknown", () => {
    const sandboxes = CHECKED_PLAY.filter(({ sandbox }) => sandbox);
    for (const { name, sandbox } of sandboxes) {
      expect(sandbox!.some(({ kind }) => kind === "plan-item") && sandbox!.every(({ words }) => words.includes("砂場")), name).toBe(true);
    }
    expect(sandboxes.map(({ name }) => name).sort()).toEqual(
      ["さくら運動公園", "二の宮公園", "大池公園", "竹園東公園", "花畑近隣公園", "茎崎運動公園", "高野台公園"].sort(),
    );
    for (const name of ["羽成公園", "さくら交通公園", "ファミリースポーツ公園", "筑波北部公園", "反町の森公園"]) expect(named(name).sandbox, name).toBeUndefined();
  });

  it("never takes exercise equipment, a chin-up bar or a basketball hoop for 遊具, so the parks known only for those are absent", () => {
    for (const { name, playground } of CHECKED_PLAY) for (const { words } of playground) expect(words, name).not.toMatch(NOT_PLAY);
    for (const name of ["かつらぎ公園", "桜南スポーツ公園"]) expect(named(name), name).toBeUndefined();
  });

  it("keeps the words that were read and the address they were read at for every park, once per park, so the next check starts from them", () => {
    expect(new Set(CHECKED_PLAY.map(({ id }) => id)).size).toBe(CHECKED_PLAY.length);
    for (const { id, name, playground, sandbox = [] } of CHECKED_PLAY) {
      expect(id, name).toMatch(/^[0-9a-f]{10}$/);
      for (const { words, url } of [...playground, ...sandbox]) {
        expect(words, name).not.toBe("");
        expect(url, name).toMatch(/^https:\/\/www\.(city\.tsukuba\.lg\.jp|doho-park\.com)\//);
      }
    }
  });
});

describe("withCheckedPlay", () => {
  const { id } = named("さくら運動公園");
  const { id: onlyPlay } = named("川口公園");

  it("adds what was checked to what the database has, in the order of the filters, and does not repeat what is there already", () => {
    const parks = withCheckedPlay([park(id, ["parking", "free"]), park(onlyPlay, ["playground", "parking"])]);
    expect(parks.map((own) => own.features)).toEqual([["playground", "sandbox", "parking", "free"], ["playground", "parking"]]);
  });

  it("goes by the id of the park and not by its name, since another park may have the same one, and leaves the others as they are", () => {
    const other = park("0000000000", ["parking"], "さくら運動公園");
    expect(withCheckedPlay([other])).toEqual([other]);
    expect(withCheckedPlay([])).toEqual([]);
  });

  it("changes neither the parks it was given nor anything but their features", () => {
    const given = park(id);
    expect(withCheckedPlay([given])).toEqual([{ ...given, features: ["playground", "sandbox"] }]);
    expect(given.features).toEqual([]);
  });

  it("tells whether any park on the page comes from the check, which decides whether its credit is shown", () => {
    expect(hasCheckedPlay([park("0000000000"), park(id)])).toBe(true);
    expect(hasCheckedPlay([park("0000000000")])).toBe(false);
  });

  it("is used by the park map alone: every other page keeps the database as it is until those pages have been judged on 2027-01-25", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(150);
    expect(Object.keys(sources).filter((path) => sources[path].includes("/checked-play"))).toEqual(["../../app/_site/ParkMapPage.tsx"]);
  });
});
