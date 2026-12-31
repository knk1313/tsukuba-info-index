import { describe, expect, it } from "vitest";
import { fitText, textWidth } from "./og-text";

const box = { width: 640, height: 270, lineHeight: 1.25, maxLines: 3, sizes: [88, 72, 64, 56, 48] };

describe("textWidth", () => {
  it("counts a Japanese character as one em and Latin letters as less, never below the real width of Noto Sans JP Bold", () => {
    expect(textWidth("祭り")).toBe(2);
    expect(textWidth("1/9")).toBeLessThan(2);
    expect(textWidth("W")).toBeGreaterThanOrEqual(0.93);
    expect(textWidth("m")).toBeGreaterThanOrEqual(0.93);
    expect(textWidth("5")).toBeGreaterThanOrEqual(0.59);
  });
});

describe("fitText", () => {
  it("draws a short name at the largest size on one line", () => {
    expect(fitText("よこはま祭り", box)).toEqual({ size: 88, lines: ["よこはま祭り"], cut: false });
  });

  it("shrinks a long name instead of cutting it, and keeps every line inside the box", () => {
    const name = "知覧特攻平和会館 館外企画展「荒鷲を目指してー陸軍飛行兵を育てた知覧」";
    const fitted = fitText(name, box);
    expect(fitted.cut).toBe(false);
    expect(fitted.size).toBeLessThan(88);
    expect(fitted.lines.length).toBeLessThanOrEqual(3);
    expect(fitted.lines.join("").replace(/\s/g, "")).toBe(name.replace(/\s/g, ""));
    for (const line of fitted.lines) expect(textWidth(line) * fitted.size).toBeLessThanOrEqual(box.width);
  });

  it("never uses more height than the box, so the lines below are not pushed off the image", () => {
    for (const length of [3, 12, 20, 30, 39, 80]) {
      const { size, lines } = fitText("祭".repeat(length), box);
      expect(lines.length * size * box.lineHeight).toBeLessThanOrEqual(box.height);
    }
  });

  it("cuts a name that is too long even at the smallest size with an ellipsis on the last line", () => {
    const fitted = fitText("あ".repeat(120), box);
    expect(fitted).toMatchObject({ size: 48, cut: true });
    expect(fitted.lines).toHaveLength(3);
    expect(fitted.lines[2].endsWith("…")).toBe(true);
    expect(textWidth(fitted.lines[2]) * 48).toBeLessThanOrEqual(box.width);
  });

  it("breaks between words, not inside them", () => {
    const { lines } = fitText("横浜市中央図書館おはなし会", { ...box, sizes: [80] });
    expect(lines).toEqual(["横浜市中央図書館", "おはなし会"]);
    expect(fitText("あさひ市立中央図書館おはなし会", { ...box, sizes: [80] }).lines).toEqual(["あさひ市立中央", "図書館おはなし会"]);
  });

  it("breaks at a space or before an opening bracket when that takes no smaller letters, and inside a phrase only when it must", () => {
    expect(fitText("横浜開港資料館 情報コーナー・横浜市中区", { ...box, maxLines: 2, sizes: [44] }).lines).toEqual(["横浜開港資料館", "情報コーナー・横浜市中区"]);
    expect(fitText("れきみんシアター「冬のむかしばなし」", { ...box, sizes: [56] }).lines).toEqual(["れきみんシアター", "「冬のむかしばなし」"]);
    expect(fitText("あ ".repeat(3) + "祭".repeat(18), { ...box, maxLines: 2, sizes: [64] }).cut).toBe(true);
  });

  it("does not cut a word that the dictionary splits by mistake, such as a katakana ending or a word after お", () => {
    expect(fitText("歳末イルミネーション2026", { ...box, height: 240 }).lines).toEqual(["歳末イルミネーション", "2026"]);
    expect(fitText("クリスマスおはなし会", { ...box, sizes: [88] }).lines).toEqual(["クリスマス", "おはなし会"]);
    expect(fitText("アウトドアフェスティバル", { ...box, sizes: [88] }).lines).toEqual(["アウトドア", "フェスティバル"]);
  });

  it("gives up one step of size when that keeps a bracketed phrase whole", () => {
    expect(fitText("冬の会（みなと図書館）", { ...box, sizes: [88, 72, 64] })).toEqual({ size: 72, lines: ["冬の会", "（みなと図書館）"], cut: false });
    expect(fitText("冬の会（みなと中央図書館分館）", { ...box, maxLines: 2, sizes: [88, 72, 64] }).size).toBe(72);
  });

  it("keeps closing marks off the start of a line and opening marks off the end", () => {
    for (let pad = 0; pad < 14; pad++) {
      const { lines } = fitText(`${"祭".repeat(pad)}「冬の星、空」（入門）ー講座。`, { ...box, sizes: [64] });
      for (const line of lines) {
        expect(line).not.toMatch(/^[」）、。ー]/);
        expect(line).not.toMatch(/[「（]$/);
      }
    }
  });

  it("keeps a number with its counter, so a year or an edition is not split", () => {
    for (let pad = 0; pad < 14; pad++) {
      const { lines } = fitText(`${"祭".repeat(pad)}第12回2027年度19世紀大会`, { ...box, sizes: [64] });
      expect(lines.some((line) => line.includes("第12回"))).toBe(true);
      expect(lines.some((line) => line.includes("2027年"))).toBe(true);
      expect(lines.some((line) => line.includes("19世紀"))).toBe(true);
    }
  });

  it("goes to smaller letters before splitting a word that is wider than the box, and splits it only at the smallest size", () => {
    expect(fitText("ア".repeat(9), box)).toEqual({ size: 64, lines: ["ア".repeat(9)], cut: false });
    const { lines } = fitText("ア".repeat(15), { ...box, sizes: [64] });
    expect(lines).toEqual(["ア".repeat(10), "ア".repeat(5)]);
  });

  it("counts a surrogate pair as one character and never cuts it in half", () => {
    expect(fitText("𠮷".repeat(60), box).lines.join("")).not.toMatch(/�|[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });

  it("leaves out emoji that Noto Sans JP does not have, because the renderer would fetch them from another site and fail without it, and keeps marks it has", () => {
    expect(fitText("🎍新春★コンサート♪🎵👨‍👩‍👧☀️❤♥🇯🇵☎", box).lines.join("")).toBe("新春★コンサート♪☀♥☎");
    expect(fitText("🎵🎵", box)).toMatchObject({ lines: [], cut: false });
  });

  it("collapses line breaks and runs of spaces, and drops a space left at a line edge", () => {
    expect(fitText("  よこはま \n　祭り  ", box).lines).toEqual(["よこはま 祭り"]);
    for (const line of fitText("冬の星空 観察会 冬の星空 観察会", box).lines) expect(line).toBe(line.trim());
  });
});
