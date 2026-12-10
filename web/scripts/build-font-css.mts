import { readFileSync, writeFileSync } from "node:fs";
import { buildNotoSansJpCss } from "../src/styles/notoSansJpCss.ts";

const read = (weight: string) => readFileSync(new URL(`../node_modules/@fontsource/noto-sans-jp/${weight}.css`, import.meta.url), "utf8");
writeFileSync(new URL("../src/styles/noto-sans-jp.css", import.meta.url), buildNotoSansJpCss(read("400"), read("700")));
