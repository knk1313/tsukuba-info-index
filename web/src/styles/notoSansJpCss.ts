import { centerNotoSansJp } from "./fontMetrics.ts";

const PACKAGE_FILES = "../../node_modules/@fontsource/noto-sans-jp/files/";

export function buildNotoSansJpCss(regular: string, bold: string): string {
  const plugin = centerNotoSansJp();
  return [
    ["400", regular],
    ["700", bold],
  ]
    .map(([weight, css]) => plugin.transform(css, `/node_modules/@fontsource/noto-sans-jp/${weight}.css`) ?? "")
    .map((css) => css.replaceAll("url(./files/", `url(${PACKAGE_FILES}`))
    .join("\n");
}
