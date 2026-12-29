const FONT_FOLDER = "./noto-sans-jp/";
const PACKAGE_FILE = /url\(\.\/files\/([\w.[\]-]+\.woff2)\) format\('woff2'\), url\([^)]*\.woff\) format\('woff'\)/g;

export function buildNotoSansJpCss(regular: string, bold: string): string {
  return [regular, bold].map((css) => css.replace(PACKAGE_FILE, `url(${FONT_FOLDER}$1) format('woff2')`)).join("\n");
}

export function fontFiles(css: string): string[] {
  return [...new Set([...css.matchAll(/url\(\.\/noto-sans-jp\/([^)]+)\)/g)].map((match) => match[1]))];
}
