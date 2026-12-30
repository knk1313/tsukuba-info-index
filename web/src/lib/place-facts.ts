import { presentFacts } from "./facts";

export interface PlaceFactsInput {
  summary: string | null;
  address: string | null;
  areas: readonly string[];
  hours: string | null;
  closedDays: string | null;
  fee: string | null;
  isFree: boolean | null;
  reservation: string | null;
  conditions: string | null;
  access: string | null;
}

export interface PlaceFact {
  term: string;
  value: string | null;
}

const LISTED_TERMS = ["コート", "面数", "照明", "施設"];
const PARKING_LABEL = "駐車場";

function sentences(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of text.replace(/\s+休館日\s+/g, "。休館日 ")) {
    if ("（(".includes(char)) depth += 1;
    if ("）)".includes(char)) depth = Math.max(0, depth - 1);
    if (depth === 0 && "。;；\n".includes(char)) {
      parts.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  return [...parts, current].map((part) => part.trim()).filter(Boolean);
}

const BREAK_WORDS = /[春夏秋冬昼]休み|学校休業日/g;
const CLOSED = /休館|休業|休園|休場|休み|休、?$/;
const OPEN = /開館|開園|開場|開けて|営業|無休|休まず|正午|\d[:：]\d{2}|\d時/;

function isClosingDays(sentence: string): boolean {
  const outside = sentence.replace(/[（(][^（）()]*[）)]/g, "").replace(BREAK_WORDS, "");
  return CLOSED.test(outside) && !OPEN.test(outside);
}

export function splitHours(hours: string | null, closedDays: string | null): { hours: string | null; closed: string | null } {
  if (!hours || closedDays?.trim()) return { hours, closed: closedDays };
  const all = sentences(hours);
  const closing = all.filter(isClosingDays);
  const open = all.filter((sentence) => !isClosingDays(sentence));
  if (closing.length === 0 || open.length === 0) return { hours, closed: null };
  return { hours: open.join("\n"), closed: closing.map((sentence) => sentence.replace(/^休館日\s+/, "")).join("\n") };
}

export function parkingSpaces(access: string | null | undefined): string | null {
  return /^駐車場(\d+台(?:（[有無]料）)?)$/.exec(access ?? "")?.[1] ?? null;
}

export function listedFacilities(summary: string | null): string | null {
  return /^施設：([^。]+)/.exec(summary ?? "")?.[1] ?? null;
}

export function facilitiesWithoutNotes(facilities: string): string {
  return facilities.replace(/（[^（）]*）/g, "");
}

export function facilityNames(facilities: string | null | undefined): string[] {
  return facilitiesWithoutNotes(facilities ?? "")
    .split("、")
    .map((facility) => facility.trim().replace(/\d+面$/, ""))
    .filter(Boolean);
}

export interface ApplicationDesk {
  name: string;
  rest: string;
}

export function applicationDesk(reservation: string | null): ApplicationDesk | null {
  const [, name, rest] = /^申込先：([^。、：]+)(。[\s\S]*)?$/.exec(reservation?.trim() ?? "") ?? [];
  return name ? { name, rest: rest ?? "" } : null;
}

function courtFacts(summary: string | null): { summary: string | null; rows: PlaceFact[] } {
  const rows: PlaceFact[] = [];
  const rest: string[] = [];
  for (const part of (summary ?? "").split("。").filter(Boolean)) {
    const colon = part.indexOf("：");
    const term = part.slice(0, Math.max(colon, 0));
    const value = part.slice(colon + 1);
    if (value && LISTED_TERMS.includes(term)) rows.push({ term, value });
    else rest.push(part);
  }
  return rows.length ? { summary: rest.join("。") || null, rows } : { summary, rows };
}

function feeLabel(isFree: boolean | null): string | null {
  if (isFree === null) return null;
  return isFree ? "無料" : "有料";
}

export function feeValue(fee: string | null, isFree: boolean | null): string | null {
  const label = feeLabel(isFree);
  if (!fee || !label) return fee ?? label;
  const agrees = isFree ? fee.includes(label) : fee.includes(label) || /[\d０-９千万]\s*円|[¥￥]/.test(fee);
  return agrees ? fee : `${label}（${fee}）`;
}

export function placeFacts(input: PlaceFactsInput): { summary: string | null; rows: PlaceFact[] } {
  const { hours, closed } = splitHours(input.hours, input.closedDays);
  const court = courtFacts(input.summary);
  const spaces = parkingSpaces(input.access);
  return {
    summary: court.summary,
    rows: presentFacts([
      { term: "住所", value: input.address },
      { term: "地域", value: input.areas.join("、") },
      { term: "利用時間", value: hours },
      { term: "休み", value: closed },
      { term: "料金", value: feeValue(input.fee, input.isFree) },
      { term: "予約", value: input.reservation },
      { term: "利用条件", value: input.conditions },
      ...court.rows,
      { term: PARKING_LABEL, value: spaces },
      { term: "アクセス", value: spaces ? null : input.access },
    ]),
  };
}
