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

export function feeDetail(label: string | null, text: string | null): string | null {
  const trimmed = text?.trim();
  if (!trimmed) return null;
  if (!label || !trimmed.startsWith(label)) return trimmed;
  const rest = trimmed.slice(label.length);
  if (rest && !/^[\s\d０-９¥￥（(［[【：:、。，・／/]/.test(rest)) return trimmed;
  return withoutPriceBrackets(rest.replace(/^[\s：:、。，・／/]+/, "")).trim() || null;
}
