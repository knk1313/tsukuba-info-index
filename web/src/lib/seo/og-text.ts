export interface TextBox {
  width: number;
  height: number;
  lineHeight: number;
  maxLines: number;
  sizes: readonly number[];
}

export interface FittedText {
  size: number;
  lines: string[];
  cut: boolean;
}

const ELLIPSIS = "…";
const NO_START = /^[、。，．,.!?！？:：;；・…ー〜～)\]）］｝」』】〉》〕”’ぁぃぅぇぉっゃゅょァィゥェォッャュョ々％%]/;
const NO_END = /[([（［｛「『【〈《〔“‘#＃第]$/;
const DIGIT_END = /[\d０-９]$/;
const COUNTER_START = /^[年月日回期歳才時分名人円周部世]/;

const PREFIX = /^[おご]$/;
const KATAKANA_END = /[ァ-ヴー]$/;
const KATAKANA_ENDING = /^[ァ-ヴー]{1,3}$/;

const PICTURES = /(?![©®‼⁉™↔↕↖↗↘↙▪▫▶◀☀☁☂☃☎☝☯♀♂♠♣♥♦♨♻⚠✂➡⬅⬆⬇〰〽㊗㊙])\p{Extended_Pictographic}|[\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0e\ufe0f\u20e3]/gu;

const words = new Intl.Segmenter("ja", { granularity: "word" });
const graphemes = new Intl.Segmenter("ja", { granularity: "grapheme" });

function charWidth(char: string): number {
  if (char === " ") return 0.3;
  if (/[WMmw@%&]/.test(char)) return 0.98;
  if (/[A-Z]/.test(char)) return 0.76;
  if (/[!-~]/.test(char)) return 0.65;
  if (/[｡-ﾟ]/.test(char)) return 0.5;
  return 1;
}

const split = (text: string) => [...graphemes.segment(text)].map(({ segment }) => segment);

export function textWidth(text: string): number {
  return split(text).reduce((sum, char) => sum + charWidth(char), 0);
}

function sticks(before: string, after: string): boolean {
  return (
    NO_START.test(after) ||
    NO_END.test(before) ||
    PREFIX.test(before) ||
    (DIGIT_END.test(before) && COUNTER_START.test(after)) ||
    (KATAKANA_END.test(before) && KATAKANA_ENDING.test(after))
  );
}

function pieces(text: string): string[] {
  const out: string[] = [];
  for (const { segment } of words.segment(text)) {
    const before = out.at(-1);
    if (before !== undefined && sticks(before, segment)) out[out.length - 1] = before + segment;
    else out.push(segment);
  }
  return out;
}

function wrapPhrases(text: string, limit: number): string[] {
  const lines: string[] = [""];
  for (const phrase of text.split(/(?<= )|(?=[「『【（(])/)) {
    const line = lines[lines.length - 1];
    if (line === "" || textWidth((line + phrase).trim()) <= limit) lines[lines.length - 1] = line + phrase;
    else lines.push(phrase);
  }
  return lines.flatMap((line) => wrap(line, limit));
}

function wrap(text: string, limit: number): string[] {
  const fits = (line: string) => textWidth(line.trim()) <= limit;
  const parts = pieces(text).flatMap((piece) => (fits(piece) ? [piece] : split(piece)));
  const lines: string[] = [""];
  for (const part of parts) {
    const line = lines[lines.length - 1];
    if (line === "" || fits(line + part)) lines[lines.length - 1] = line + part;
    else lines.push(part);
  }
  return lines.map((line) => line.trim()).filter(Boolean);
}

function withEllipsis(line: string, limit: number): string {
  const chars = split(line);
  while (chars.length > 1 && textWidth(chars.join("") + ELLIPSIS) > limit) chars.pop();
  return chars.join("").replace(/[\s、。・「『（(【]+$/, "") + ELLIPSIS;
}

export function fitText(text: string, { width, height, lineHeight, maxLines, sizes }: TextBox): FittedText {
  const clean = text.replace(PICTURES, "").replace(/\s+/g, " ").trim();
  const roomAt = (size: number) => Math.max(1, Math.min(maxLines, Math.floor(height / (size * lineHeight))));
  const wholePhrases = (size: number | undefined): FittedText | null => {
    if (size === undefined) return null;
    const lines = wrapPhrases(clean, width / size);
    return lines.length <= roomAt(size) ? { size, lines, cut: false } : null;
  };
  const widest = Math.max(0, ...pieces(clean).map((piece) => textWidth(piece.trim())));
  for (const [i, size] of sizes.entries()) {
    if (widest * size > width && i < sizes.length - 1) continue;
    const whole = wholePhrases(size);
    if (whole) return whole;
    const lines = wrap(clean, width / size);
    if (lines.length <= roomAt(size)) return wholePhrases(sizes[i + 1]) ?? { size, lines, cut: false };
  }
  const size = sizes[sizes.length - 1];
  const room = roomAt(size);
  const lines = wrap(clean, width / size);
  return { size, lines: [...lines.slice(0, room - 1), withEllipsis(lines[room - 1], width / size)], cut: true };
}
