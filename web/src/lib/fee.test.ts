import { describe, expect, it } from "vitest";
import { formatEventFee } from "@/components";
import { feeDetail } from "./fee";
import { eventFee } from "./search/mappers";

describe("the fee text beside its short label", () => {
  it.each([
    ["有料 1部 5,000円 2部 5,000円", "1部 5,000円 2部 5,000円"],
    ["有料：500円", "500円"],
    ["有料500円", "500円"],
    ["有料５００円", "５００円"],
    ["有料￥500", "￥500"],
    ["有料・500円", "500円"],
    ["有料【前売】500円", "【前売】500円"],
    ["有料（一般200円、高校生以下無料（要証明））", "一般200円、高校生以下無料（要証明）"],
    ["有料 (一般 3,000円 小学生 500円) ただし、優待招待あり (一般 2,800円)", "一般 3,000円 小学生 500円 ただし、優待招待あり (一般 2,800円)"],
    ["有料\n（一般 3,000円）\n当日 3,500円", "一般 3,000円\n当日 3,500円"],
  ])("does not say the label again: %s", (text, detail) => {
    expect(feeDetail("有料", text)).toBe(detail);
  });

  it("keeps brackets that hold a condition and not the price, because the text after them needs them", () => {
    expect(feeDetail("有料", "有料（全席自由）2,000円（当日500円増）")).toBe("（全席自由）2,000円（当日500円増）");
    expect(feeDetail("有料", "有料（当日500円増）2,000円")).toBe("（当日500円増）2,000円");
    expect(feeDetail("有料", "有料（1部のみ")).toBe("（1部のみ");
  });

  it("keeps the brackets when a comma or a slash follows them, so no price runs into the next words", () => {
    expect(feeDetail("有料", "有料（一般500円）、中学生以下無料")).toBe("（一般500円）、中学生以下無料");
    expect(feeDetail("有料", "有料（500円/人）/要予約")).toBe("（500円/人）/要予約");
  });

  it("keeps a word that only begins with the label, because 有料観覧席 without 有料 would read as every seat", () => {
    expect(feeDetail("有料", "有料観覧席 2,000円")).toBe("有料観覧席 2,000円");
  });

  it("leaves a text without the label as the source wrote it", () => {
    expect(feeDetail("有料", "[全席自由] 1,000円")).toBe("[全席自由] 1,000円");
    expect(feeDetail(null, "有料 500円")).toBe("有料 500円");
  });

  it.each([null, "", "  ", "有料", "有料。"])("says nothing more when the source gives only the label: %s", (text) => {
    expect(feeDetail("有料", text)).toBeNull();
  });
});

describe("the source text of an event shown under 無料", () => {
  it.each([
    "無料",
    "無料。",
    "無料！",
    "無料!",
    "無料！！",
    "無料♪",
    "無料です。",
    "無料 無料",
    "無料　無料",
    "無料（無料）",
    "無料（参加無料）",
    "（無料）",
    "【無料】",
    "無料ご招待",
    "参加無料",
    "入場無料",
    "入場無料！",
    "観覧無料",
    "鑑賞無料",
    "聴講無料",
    "入館無料。",
    "参加費無料",
    "参加費　無料",
    "参加費：無料",
    "参加費は無料です。",
    "受講料無料",
    "入場料：無料",
    "費用 無料",
    "料金：無料",
  ])("is not shown when it only says 無料 again: %s", (text) => {
    expect(feeDetail("無料", text)).toBeNull();
  });

  it.each([
    ["無料 無料（要予約）", "要予約"],
    ["無料！要予約", "要予約"],
    ["無料※要予約", "※要予約"],
    ["【無料】要予約", "要予約"],
    ["入場無料（要整理券）", "要整理券"],
    ["入場無料（全席自由席）", "全席自由席"],
    ["参加無料・申込不要", "申込不要"],
    ["観覧無料（先着250席）", "先着250席"],
    ["参加費は無料です。事前に申し込んでください", "事前に申し込んでください"],
    ["無料ご招待（先着100名）", "先着100名"],
  ])("loses only the repeated words and keeps what follows them: %s", (text, detail) => {
    expect(feeDetail("無料", text)).toBe(detail);
  });

  it.each([
    ["無料（中学生以下）", "中学生以下"],
    ["無料（一部有料）", "一部有料"],
    ["無料（材料費は実費）", "材料費は実費"],
    ["無料 ※内容により材料費がかかります。", "※内容により材料費がかかります。"],
    ["無料、駐車場は有料", "駐車場は有料"],
    ["無料（子ども）、500円（大人）", "（子ども）、500円（大人）"],
  ])("keeps a condition, an extra charge, and the note in the brackets: %s", (text, detail) => {
    expect(feeDetail("無料", text)).toBe(detail);
  });

  it.each([
    "小学生以下無料",
    "高校生以下は無料",
    "市民無料",
    "1日目無料",
    "駐車場無料",
    "体験無料",
    "一部無料",
  ])("keeps the whole text when 無料 is said of some people or some things only: %s", (text) => {
    expect(feeDetail("無料", text)).toBe(text);
  });

  it.each([
    "入場無料、体験500円",
    "参加費無料（材料費は実費）",
    "参加無料、保険料50円",
    "入場無料（一部有料）",
    "入場無料、駐車場無料",
    "入場無料、飲食代は別途",
    "【無料】小学生【有料】大人500円",
  ])("keeps what is free by name when the text also speaks of another charge, or the 無料 would seem to cover it: %s", (text) => {
    expect(feeDetail("無料", text)).toBe(text);
  });

  it.each([
    "無料招待券あり",
    "無料ご招待券が必要",
    "無料ですが、材料費がかかります",
    "無料30分",
    "無料 ～ 1,000円",
    "無料～1,000円",
    "入場無料の日",
  ])("keeps a word, a sentence or a range that only begins like 無料: %s", (text) => {
    expect(feeDetail("無料", text)).toBe(text);
  });

  it("keeps a 無料 that comes after other words, since cutting the end could cut whom it is for", () => {
    expect(feeDetail("無料", "予約不要、無料")).toBe("予約不要、無料");
    expect(feeDetail("無料", "図書館映画会（無料）")).toBe("図書館映画会（無料）");
  });

  it("leaves the text whole when it is not known whether the event is free, because no label stands before it", () => {
    expect(feeDetail(null, "参加無料")).toBe("参加無料");
    expect(feeDetail(null, "無料 無料")).toBe("無料 無料");
  });
});

describe("the source text of an event shown under 有料", () => {
  it.each(["有料！", "有料です。", "有料 有料", "参加費有料", "入場料：有料"])("is not shown when it only says 有料 again: %s", (text) => {
    expect(feeDetail("有料", text)).toBeNull();
  });

  it("keeps the price, whom it is for, and the name of what has a price", () => {
    expect(feeDetail("有料", "有料 有料 500円")).toBe("500円");
    expect(feeDetail("有料", "有料（一般500円、中学生以下無料）")).toBe("一般500円、中学生以下無料");
    expect(feeDetail("有料", "入場有料 500円、参加無料")).toBe("入場有料 500円、参加無料");
    expect(feeDetail("有料", "中学生以下無料、一般500円")).toBe("中学生以下無料、一般500円");
    expect(feeDetail("有料", "無料（中学生以下）、500円（一般）")).toBe("無料（中学生以下）、500円（一般）");
  });

  it("drops the repeated 有料 before an upper price too, since 有料 is no end of a range as 無料 is", () => {
    expect(feeDetail("有料", "有料 ～1,000円")).toBe("～1,000円");
    expect(feeDetail("有料", "有料（～1,000円）")).toBe("～1,000円");
  });
});

describe("the fee on an event card", () => {
  it("says 有料 once even when the source text starts with it", () => {
    expect(formatEventFee(eventFee(false, "有料 1部 5,000円 2部 5,000円"))).toBe("有料（1部 5,000円 2部 5,000円）");
    expect(formatEventFee(eventFee(false, "有料"))).toBe("有料");
  });
});
