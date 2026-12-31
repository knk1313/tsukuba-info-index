import { describe, expect, it } from "vitest";
import placePages from "../app/_site/PlacePages.tsx?raw";
import { applicationDesk, listedFacilities, parkingSpaces, placeFacts, splitHours, type PlaceFactsInput } from "./place-facts";

const input: PlaceFactsInput = {
  summary: null, address: null, areas: [], hours: null, closedDays: null, fee: null, isFree: null, reservation: null, conditions: null, access: null,
};
const row = (over: Partial<PlaceFactsInput>, term: string) => placeFacts({ ...input, ...over }).rows.find((r) => r.term === term)?.value;

describe("closing days written inside the opening hours", () => {
  it("moves whole sentences about closing days out of the hours, keeping the source wording", () => {
    expect(splitHours("09:00〜22:00。年末年始は休館", null)).toEqual({ hours: "09:00〜22:00", closed: "年末年始は休館" });
    expect(splitHours("9:00〜22:00。祝日（月曜日が祝日の場合翌日も）、年末・年始休", null)).toEqual({
      hours: "9:00〜22:00",
      closed: "祝日（月曜日が祝日の場合翌日も）、年末・年始休",
    });
  });

  it("puts each sentence on its own line and keeps notes about reception and early closing with the hours", () => {
    expect(
      splitHours(
        "9:00〜21:00（火水木金土日）。月曜日、祝日（祝日が月曜日の場合は翌火曜日も）、年末年始（12月29日～1月3日）は休館;窓口、電話受付は9時～17時;19時以降の施設利用がない場合は19時に閉館",
        null,
      ),
    ).toEqual({
      hours: "9:00〜21:00（火水木金土日）\n窓口、電話受付は9時～17時\n19時以降の施設利用がない場合は19時に閉館",
      closed: "月曜日、祝日（祝日が月曜日の場合は翌火曜日も）、年末年始（12月29日～1月3日）は休館",
    });
  });

  it("splits at the word 休館日 when the source runs it on after the hours", () => {
    expect(splitHours("午前9時から午後5時まで 休館日 毎月第2水曜日、年末年始。 ※公民館図書室は、第1月曜日も休館です。", null)).toEqual({
      hours: "午前9時から午後5時まで",
      closed: "毎月第2水曜日、年末年始\n※公民館図書室は、第1月曜日も休館です",
    });
  });

  it("still sees closing days when a note in brackets follows them", () => {
    expect(splitHours("10:00〜20:00。特別整理日、年末・年始休、（月曜日でも第1月曜、祝日は開館）", null).closed).toBe(
      "特別整理日、年末・年始休、（月曜日でも第1月曜、祝日は開館）",
    );
  });

  it("keeps sentences that say when a place is open, even if they contain a word for a break, since showing them under 休み would say the opposite", () => {
    for (const note of ["夏休み期間は毎日開館", "学校休業日は8時から", "昼休みも窓口を開けています", "年中無休", "年末年始も休まず営業", "土曜日は正午まで、日曜日は休館"]) {
      expect(splitHours(`9:00〜17:00。${note}`, null).closed, note).toBeNull();
    }
    expect(splitHours("9:00〜17:00。臨時休業日あり", null).closed).toBe("臨時休業日あり");
  });

  it("does not split inside brackets, nor move a sentence that also states a time, since cutting it could change what it says", () => {
    for (const text of ["月曜日〜金曜日 8:30〜18:00（学校休業日は8:00から。臨時休業日を除く）、第2土曜日 8:30〜12:00", "平日は9:00から、日曜日は休館"]) {
      expect(splitHours(text, null)).toEqual({ hours: text, closed: null });
    }
  });

  it("leaves both alone when the source already gives the closing days separately, or gives no hours at all", () => {
    expect(splitHours("9:00〜17:00。月曜日休館", "月曜日")).toEqual({ hours: "9:00〜17:00。月曜日休館", closed: "月曜日" });
    expect(splitHours("月曜日休館", null)).toEqual({ hours: "月曜日休館", closed: null });
    expect(splitHours(null, null)).toEqual({ hours: null, closed: null });
  });
});

describe("place fact rows", () => {
  it("names the row 駐車場 when the access text is only a number of parking spaces", () => {
    expect(placeFacts({ ...input, access: "駐車場76台（有料）" }).rows).toEqual([{ term: "駐車場", value: "76台（有料）" }]);
  });

  it("keeps any other access text as アクセス, since it may describe only one of several lots", () => {
    const facts = placeFacts({ ...input, access: "駅から徒歩3分。駐車場20台" });
    expect(facts.rows.map((r) => r.term)).toEqual(["アクセス"]);
    expect(parkingSpaces("臨時駐車場20台（イベント時のみ）")).toBeNull();
  });

  it("turns the court details in a summary into rows and leaves the rest as the summary", () => {
    expect(placeFacts({ ...input, summary: "コート：ハード。面数：5面。照明：なし。県営" })).toEqual({
      summary: "県営",
      rows: [
        { term: "コート", value: "ハード" },
        { term: "面数", value: "5面" },
        { term: "照明", value: "なし" },
      ],
    });
    expect(placeFacts({ ...input, summary: "照明：あり、料金：1時間500円" }).rows).toEqual([{ term: "照明", value: "あり、料金：1時間500円" }]);
    expect(placeFacts({ ...input, summary: "遊具等：すべり台" })).toEqual({ summary: "遊具等：すべり台", rows: [] });
  });

  it("gives the facilities of a park their own row and leaves its flowers as the summary", () => {
    expect(placeFacts({ ...input, summary: "施設：テニスコート2面（1面2時間530円）、野球場。特徴：桜、蓮", access: "駐車場150台（無料）" })).toEqual({
      summary: "特徴：桜、蓮",
      rows: [
        { term: "施設", value: "テニスコート2面（1面2時間530円）、野球場" },
        { term: "駐車場", value: "150台（無料）" },
      ],
    });
  });

  it("reads the facilities only from a sentence that is that list, so the notes other cities write about a park never count as facilities", () => {
    expect(listedFacilities("施設：プール（屋外、7・8月）、展望塔。特徴：桜")).toBe("プール（屋外、7・8月）、展望塔");
    for (const text of ["遊具等：複合系遊具 健康器具：ぶら下がり系", "遊具等：砂場。近くの施設：プール", "桜がきれいな施設：公園", "特徴：桜", "", null]) {
      expect(listedFacilities(text)).toBeNull();
    }
  });

  it("says 無料 or 有料 in the fee row when only that much is known, and keeps the wording of the source when there is one", () => {
    expect(row({ isFree: true }, "料金")).toBe("無料");
    expect(row({ isFree: true, fee: "無料（一部有料）" }, "料金")).toBe("無料（一部有料）");
    expect(row({ isFree: false }, "料金")).toBe("有料");
    expect(row({ isFree: false, fee: "大人210円" }, "料金")).toBe("大人210円");
    expect(row({ isFree: null }, "料金")).toBeUndefined();
    expect(row({ isFree: null, fee: "大人210円" }, "料金")).toBe("大人210円");
  });

  it("puts 無料 or 有料 in front of a fee text that does not say it, since the text alone would read as the opposite", () => {
    expect(row({ isFree: true, fee: "会議室は1時間500円" }, "料金")).toBe("無料（会議室は1時間500円）");
    expect(row({ isFree: false, fee: "65歳以上は無料" }, "料金")).toBe("有料（65歳以上は無料）");
    for (const fee of ["大人 500 円", "1人¥500", "1回2千円"]) expect(row({ isFree: false, fee }, "料金"), fee).toBe(fee);
  });

  it("says the same in the description for search engines, which also keeps a bare 有料 out of the title, since a title that promises 料金 should lead to an amount", () => {
    expect(placePages).toContain("fee: place.fee_text || place.is_free ? feeValue(place.fee_text, place.is_free) : null,");
  });

  it("has no 設備 row, since the detail page shows the amenities as tiles above the table and the same words twice would only push the hours down", () => {
    expect(placePages).toContain("<AmenityTiles amenities={orderedAmenities(config.kind, place.amenities, place.is_free)} />");
    expect(placePages.indexOf("<AmenityTiles")).toBeGreaterThan(placePages.indexOf("<EntityHeader"));
    expect(placePages.indexOf("<AmenityTiles")).toBeLessThan(placePages.indexOf("<FactTable"));
  });
});

describe("the place that takes applications", () => {
  it("reads the name that follows 申込先 up to the first full stop, and keeps what comes after it so the way to book is shown beside the link", () => {
    expect(applicationDesk("申込先：都筑スポーツセンター")).toEqual({ name: "都筑スポーツセンター", rest: "" });
    expect(applicationDesk("申込先：都筑スポーツセンター。28日前から窓口で予約")).toEqual({ name: "都筑スポーツセンター", rest: "。28日前から窓口で予約" });
  });

  it("shows the way to book after the link on the detail page", () => {
    expect(placePages).toMatch(/<Link href=\{desk\.href\}>\{desk\.name\}<\/Link>\s*\{desk\.rest\}/);
  });

  it("reads no name when the text names no single place, since a link would then go to the wrong page", () => {
    for (const text of ["申込先：都筑スポーツセンター、中スポーツセンター", "申込先：窓口：都筑スポーツセンター", "28日前から窓口で予約", "予約不要", "", null]) {
      expect(applicationDesk(text)).toBeNull();
    }
  });
});
