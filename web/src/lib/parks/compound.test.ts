import { describe, expect, it } from "vitest";
import { compoundOf, parkNameOf } from "./compound";

const facility = (public_id: string, name: string) => ({ public_id, name });
const park = (id: string, name: string, city = "tsukuba") => ({ id, name, city: { slug: city, name: city } });

const names = (id: string, name: string, sports: ReturnType<typeof facility>[], parks: ReturnType<typeof park>[], city = "tsukuba") => {
  const found = compoundOf({ id, name, city }, sports, parks);
  return found && { name: found.name, places: [...found.parks, ...found.facilities].map((place) => place.name) };
};

describe("the name of the park a place belongs to", () => {
  it.each([
    ["川口運動公園（陸上競技場）", "川口運動公園"],
    ["新治運動公園（多目的グラウンド）", "新治運動公園"],
    ["さくら運動公園 テニスコート", "さくら運動公園"],
    ["茎崎運動公園　野球場・多目的広場", "茎崎運動公園"],
    ["洞峰公園体育館", "洞峰公園"],
    ["乙戸ファミリースポーツ公園テニス場", "乙戸ファミリースポーツ公園"],
    ["つくばウェルネスパーク プール", "つくばウェルネスパーク"],
    ["さくら運動公園", "さくら運動公園"],
    ["J:COMスタジアム土浦（川口運動公園野球場）", "川口運動公園"],
    ["つくば電気通信新治グラウンド（新治運動公園多目的グラウンド）", "新治運動公園"],
    ["田中冷設神立野球場（神立公園野球場）", "神立公園"],
  ])("is what stands before the kind of court or field, in the brackets too when the sign of a sponsor comes first: %s", (name, expected) => {
    expect(parkNameOf(name)).toBe(expected);
  });

  it.each(["谷田部テニスコート", "吉沼野球場", "桜総合体育館", "武道館", "つくば市立中央図書館", "水郷テニスコート（霞ヶ浦総合公園内）"])(
    "is not known for a name that does not begin with one, since 谷田部 is a district whose courts, gym and field stand apart: %s",
    (name) => {
      expect(parkNameOf(name)).toBeNull();
    },
  );

  it.each(["さくら公園通り集会所", "中央公園前テニスコート", "洞峰公園 駐車場", "茎崎運動公園 野球場・西館", "（テニスコート）", ""])(
    "is not known when anything but courts and fields follows, since the place may only be named after the park: %s",
    (name) => {
      expect(parkNameOf(name)).toBeNull();
    },
  );
});

describe("the places that make up one park", () => {
  const sports = [
    facility("t", "さくら運動公園 テニスコート"),
    facility("b", "さくら運動公園 野球場"),
    facility("s", "さくら公園 テニスコート"),
  ];
  const parks = [park("P", "さくら運動公園"), park("Q", "さくら公園"), park("R", "さくら交通公園")];

  it("links a park to its courts, and a court to the park and the other courts, park first, without the place itself", () => {
    expect(names("P", "さくら運動公園", sports, parks)).toEqual({ name: "さくら運動公園", places: ["さくら運動公園 テニスコート", "さくら運動公園 野球場"] });
    expect(names("t", "さくら運動公園 テニスコート", sports, parks)).toEqual({ name: "さくら運動公園", places: ["さくら運動公園", "さくら運動公園 野球場"] });
  });

  it("needs the whole name of the park to be the same, so さくら公園, さくら運動公園 and さくら交通公園 stay apart", () => {
    expect(names("Q", "さくら公園", sports, parks)?.places).toEqual(["さくら公園 テニスコート"]);
    expect(names("R", "さくら交通公園", sports, parks)).toBeNull();
    expect(names("x", "みどりの中央公園", [facility("c", "中央公園 テニスコート")], [park("m", "中央公園")])).toBeNull();
  });

  it("links courts to each other where the park has no page of its own", () => {
    const kawaguchi = ["テニスコート", "野球場", "陸上競技場"].map((part, i) => facility(`k${i}`, `川口運動公園（${part}）`));
    expect(names("k1", "川口運動公園（野球場）", kawaguchi, [])?.places).toEqual(["川口運動公園（テニスコート）", "川口運動公園（陸上競技場）"]);
  });

  it("takes ヶ and ケ for the same letter, since sources write 霞ヶ浦総合公園 and 霞ケ浦総合公園, and keeps the spelling of the page itself in the heading", () => {
    const court = [facility("t", "霞ケ浦総合公園 テニスコート")];
    const home = [park("P", "霞ヶ浦総合公園", "tsuchiura")];
    expect(names("P", "霞ヶ浦総合公園", court, home, "tsuchiura")).toEqual({ name: "霞ヶ浦総合公園", places: ["霞ケ浦総合公園 テニスコート"] });
    expect(names("t", "霞ケ浦総合公園 テニスコート", court, home, "tsuchiura")).toEqual({ name: "霞ケ浦総合公園", places: ["霞ヶ浦総合公園"] });
  });

  it("does not compare addresses, because さくら運動公園 is listed at 流星台 and its courts at 金田", () => {
    const court = { ...facility("t", "さくら運動公園 テニスコート"), address: "茨城県つくば市金田1603" };
    const home = { ...park("P", "さくら運動公園"), address: "茨城県つくば市流星台63番地" };
    expect(names("P", "さくら運動公園", [court], [home])?.places).toEqual(["さくら運動公園 テニスコート"]);
  });

  it("links nothing when two parks of the city share the name, since the name no longer says which one the court is in", () => {
    const twins = [park("a", "中央公園"), park("b", "中央公園")];
    const court = [facility("c", "中央公園 テニスコート"), facility("d", "中央公園 野球場")];
    expect(names("c", "中央公園 テニスコート", court, twins)).toBeNull();
    expect(names("a", "中央公園", court, twins)).toBeNull();
  });

  it("does not take a park of the same name in another city", () => {
    expect(names("c", "中央公園 テニスコート", [facility("c", "中央公園 テニスコート")], [park("m", "中央公園", "moriya")])).toBeNull();
  });

  it("gives nothing for a park without courts and for a place whose name tells no park", () => {
    expect(names("R", "さくら交通公園", sports, parks)).toBeNull();
    expect(names("z", "谷田部テニスコート", [facility("z", "谷田部テニスコート"), facility("y", "谷田部野球場")], [])).toBeNull();
  });
});
