import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CENTERED_METRICS, SHIPPED_METRICS } from "./fontMetrics";
import { withWoff2Metrics, woff2Data, woff2Metrics } from "./woff2";

const shipped = (name: string) => readFileSync(join(__dirname, "../../node_modules/@fontsource/noto-sans-jp/files", name));

const KANJI = "noto-sans-jp-119-400-normal.woff2";
const LATIN_BOLD = "noto-sans-jp-latin-700-normal.woff2";

describe("vertical metrics inside a WOFF2 file", () => {
  it("reads the shipped font as 1160 over and 288 under the baseline in both the hhea table, which Safari and Chrome use, and the Windows fields of OS/2", () => {
    for (const name of [KANJI, LATIN_BOLD]) expect(woff2Metrics(shipped(name)), name).toEqual({ ...SHIPPED_METRICS, win: SHIPPED_METRICS });
  });

  it("writes new metrics into both tables and leaves the file length in the header equal to the file, padded to 4 bytes", async () => {
    for (const name of [KANJI, LATIN_BOLD]) {
      const file = await withWoff2Metrics(shipped(name), CENTERED_METRICS);
      expect(woff2Metrics(file), name).toEqual({ ...CENTERED_METRICS, win: CENTERED_METRICS });
      expect(file.readUInt32BE(8), name).toBe(file.length);
      expect(file.length % 4, name).toBe(0);
    }
  });

  it("changes nothing else: at most the 8 bytes of the four fields differ, glyphs included, writing the shipped metrics back restores every byte, and the original buffer is not touched", async () => {
    for (const name of [KANJI, LATIN_BOLD]) {
      const original = shipped(name);
      const copy = Buffer.from(original);
      const centered = await withWoff2Metrics(original, CENTERED_METRICS);
      const [before, after] = [woff2Data(original), woff2Data(centered)];
      expect(after.length, name).toBe(before.length);
      const changed = before.reduce((count, byte, index) => count + (byte === after[index] ? 0 : 1), 0);
      expect(changed, name).toBeGreaterThan(0);
      expect(changed, name).toBeLessThanOrEqual(8);
      expect(woff2Data(await withWoff2Metrics(centered, SHIPPED_METRICS)).equals(before), name).toBe(true);
      expect(original.equals(copy), name).toBe(true);
    }
  });

  it("stops the build on a file that is not WOFF2, or that carries metadata or private data the rewrite would misplace, instead of shipping a broken font", async () => {
    expect(() => woff2Metrics(Buffer.from("wOFF".padEnd(64, "\0")))).toThrow("WOFF2");
    const withPrivateData = Buffer.from(shipped(KANJI));
    withPrivateData.writeUInt32BE(1, 40);
    await expect(withWoff2Metrics(withPrivateData, CENTERED_METRICS)).rejects.toThrow("付属データ");
  });
});
