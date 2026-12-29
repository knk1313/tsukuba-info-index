import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { CENTERED_METRICS } from "../src/styles/fontMetrics.ts";
import { buildNotoSansJpCss, fontFiles } from "../src/styles/notoSansJpCss.ts";
import { withWoff2Metrics } from "../src/styles/woff2.ts";

const source = new URL("../node_modules/@fontsource/noto-sans-jp/", import.meta.url);
const styles = new URL("../src/styles/", import.meta.url);
const fonts = new URL("noto-sans-jp/", styles);

const read = (weight: string) => readFileSync(new URL(`${weight}.css`, source), "utf8");
const css = buildNotoSansJpCss(read("400"), read("700"));
writeFileSync(new URL("noto-sans-jp.css", styles), css);

rmSync(fonts, { recursive: true, force: true });
mkdirSync(fonts);
await Promise.all(
  fontFiles(css).map(async (file) =>
    writeFileSync(new URL(file, fonts), await withWoff2Metrics(readFileSync(new URL(`files/${file}`, source)), CENTERED_METRICS)),
  ),
);
