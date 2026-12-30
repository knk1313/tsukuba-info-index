function withoutPriceBrackets(text: string): string {
  if (!/^[（(]/.test(text)) return text;
  let depth = 0;
  for (let at = 0; at < text.length; at += 1) {
    if (/[（(]/.test(text[at])) depth += 1;
    if (/[）)]/.test(text[at])) depth -= 1;
    if (depth > 0) continue;
    const inner = text.slice(1, at);
    const after = text.slice(at + 1);
    if (!after.trim()) return inner;
    if (!inner.includes("円") || /[増引含込別]/.test(inner) || /^\s*[、。，．,.・／/]/.test(after)) return text;
    return /^\s/.test(after) ? `${inner}${after}` : `${inner} ${after}`;
  }
  return text;
}

const SEPARATORS = /^[\s：:、，,。．.・／/！!♪]+/;
const BREAK = String.raw`[\s¥￥（([［【：:、，,。．.・／/！!♪※]`;
const FEE_NAMES = "(?:(?:参加|入場|観覧|鑑賞|観賞|受講|聴講|見学|入館|入園|利用)(?:費|料金|料)?|費用|料金)";
const RANGE = /^[～〜~]/;
const OTHER_CHARGE = /[円¥￥費料代]|別途|負担/;
const BRACKETS = ["（）", "()", "【】", "［］", "[]"];

function repeated(label: string): RegExp {
  const digit = label === "有料" ? String.raw`|[\d０-９]` : "";
  const bare = `${label}(?:です|ご招待)?(?=$|${BREAK}${digit})`;
  const enclosed = BRACKETS.map(([open, close]) => `\\${open}${label}\\${close}`).join("|");
  return new RegExp(String.raw`^(?:(${FEE_NAMES}(?:は|が)?[\s：:]*)?${bare}|(${enclosed}))`);
}

function withoutLabel(label: string, text: string): string {
  const [opening, named, enclosed] = repeated(label).exec(text) ?? [];
  if (opening === undefined) return text;
  const rest = text.slice(opening.length).replace(SEPARATORS, "");
  if ((label === "無料" && RANGE.test(rest)) || ((named || enclosed) && OTHER_CHARGE.test(rest))) return text;
  return withoutPriceBrackets(rest).trim();
}

export function feeDetail(label: string | null, text: string | null): string | null {
  let detail = text?.trim() ?? "";
  while (label && detail) {
    const shorter = withoutLabel(label, detail);
    if (shorter === detail) break;
    detail = shorter;
  }
  return detail || null;
}
