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

describe("the fee on an event card", () => {
  it("says 有料 once even when the source text starts with it", () => {
    expect(formatEventFee(eventFee(false, "有料 1部 5,000円 2部 5,000円"))).toBe("有料（1部 5,000円 2部 5,000円）");
    expect(formatEventFee(eventFee(false, "有料"))).toBe("有料");
  });
});
