export function minifyCss(css: string): string {
  return css
    .replace(/\s+/g, " ")
    .replace(/\s*([{}:;,>])\s*/g, "$1")
    .replace(/;}/g, "}")
    .trim();
}

export function mediaBlock(css: string, px: number): string {
  const head = `@media (max-width: ${px}px) {`;
  const start = css.indexOf(head);
  if (start < 0) throw new Error(`no ${head} block`);
  let depth = 0;
  for (let i = start + head.length - 1; i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(start, i + 1);
  }
  throw new Error(`unclosed ${head} block`);
}

export function styleTags(markup: string): string[] {
  return [...markup.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
}

export function sameRulesAt(css: string, px: number): string {
  return minifyCss(mediaBlock(css, 640)).replaceAll("640", String(px));
}
