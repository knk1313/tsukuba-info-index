import { describe, expect, it } from "vitest";
import eventPage from "../app/(site)/events/[id]/page.tsx?raw";
import { eventFacts } from "./facts";
import { formerName, nameForSearch } from "./former-name";

describe("the ceremony that used to be called 成人式", () => {
  it("is known by its former name, since cities renamed it when adulthood moved to 18 but people still search for 成人式", () => {
    for (const name of ["二十歳のつどい", "令和9年 土浦市二十歳の集い", "20歳を祝う会", "２０歳の式典", "はたちの集い", "ハタチのつどい", "20才のつどい", "二十歳の記念式典", "二十歳（はたち）のつどい", "二十歳の門出を祝う会", "二十歳のつどい2027", "二十歳のつどい（第1部）"]) {
      expect(formerName(name), name).toBe("成人式");
      expect(nameForSearch(name), name).toBe(`${name}（成人式）`);
    }
  });

  it("is left as it is when the name already says 成人式", () => {
    const name = "令和9年守谷市二十歳の記念式典（旧・成人式）";
    expect(formerName(name)).toBeNull();
    expect(nameForSearch(name)).toBe(name);
  });

  it("is not read into what goes on around the ceremony, nor into gatherings that only mention the age, since the ceremony must be what the name ends with", () => {
    for (const name of ["二十歳のつどい実行委員募集", "二十歳のつどい前撮り会", "20歳以上限定 日本酒を楽しむ集い", "20歳代・30歳代の子育てのつどい", "20歳からのワイン好きの集い", "二十歳の献血の集い", "二十歳のつどい実行委員会", "二十歳のつどいリハーサル", "二十歳のつどい振袖展示会", "二十歳のつどい着付け相談", "二十歳のつどい 記念写真展", "二十歳のつどい（実行委員募集）", "百二十歳を祝う会"]) {
      expect(formerName(name), name).toBeNull();
    }
  });

  it("is not read into other events for people of that age, nor into an anniversary, which would be a wrong fact", () => {
    for (const name of ["はたちの献血キャンペーン", "二十歳の健康相談", "開館20周年記念式典", "120歳を祝う会", "成人向け講座のつどい", "おはなし会"]) {
      expect(formerName(name), name).toBeNull();
      expect(nameForSearch(name), name).toBe(name);
    }
  });
});

describe("where the former name is shown", () => {
  it("is in the title, the description and a row of the page, so the search result says nothing the page does not", () => {
    expect(eventPage.match(/name: nameForSearch\(entity\.name\)/g)).toHaveLength(3);
    expect(eventPage).toContain("formerName: formerName(entity.name)");
    const facts = { schedules: [], extraCount: 0, place: "", fee: null, feeText: null, audiences: [] };
    expect(eventFacts({ ...facts, formerName: "成人式" })).toEqual([{ term: "旧称", value: "成人式", note: null, detail: null }]);
    expect(eventFacts({ ...facts, formerName: null })).toEqual([]);
  });

  it("is not in the heading or in the name of the structured data, which keep the official name", () => {
    expect(eventPage).toContain("title={entity.name}");
    expect(eventPage).toMatch(/eventJsonLd\(\{\s*name: entity\.name,/);
  });
});
