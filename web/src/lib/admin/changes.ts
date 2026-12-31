import type { SectionKind } from "@/site/sections";

export type EntityKind = SectionKind;
export type Snapshot = Readonly<Record<string, unknown>>;
export type Changes = Record<string, unknown>;

export interface FieldSpec {
  name: string;
  label: string;
  formLabel?: string;
  type: "text" | "textarea" | "url" | "boolean" | "number" | "list" | "amenities" | "occurrences" | "select";
  options?: readonly { value: string; label: string }[];
}

const COMMON: FieldSpec[] = [
  { name: "name", label: "名称", type: "text" },
  { name: "summary", label: "概要", type: "textarea" },
  { name: "city_slug", label: "市町村", type: "select" },
  { name: "category_slug", label: "種類", type: "select" },
];

const PLACE: FieldSpec[] = [
  { name: "address", label: "住所", type: "text" },
  { name: "latitude", label: "緯度", type: "number" },
  { name: "longitude", label: "経度", type: "number" },
  { name: "hours_text", label: "利用時間", type: "textarea" },
  { name: "closed_days_text", label: "休み", type: "text" },
  { name: "is_free", label: "無料", type: "boolean" },
  { name: "fee_text", label: "料金", type: "textarea" },
  { name: "reservation_text", label: "予約", type: "textarea" },
  { name: "conditions_text", label: "利用条件", type: "textarea" },
  { name: "access_text", label: "アクセス", type: "textarea" },
  { name: "official_url", label: "公式サイト", type: "url" },
  { name: "amenities", label: "設備", type: "amenities" },
];

const EVENT: FieldSpec[] = [
  { name: "occurrences", label: "開催日", type: "occurrences" },
  {
    name: "event_status",
    label: "開催状況",
    type: "select",
    options: [
      { value: "scheduled", label: "開催予定" },
      { value: "cancelled", label: "中止" },
      { value: "postponed", label: "日程変更" },
      { value: "unknown", label: "不明" },
    ],
  },
  { name: "venue_name", label: "会場", type: "text" },
  { name: "address", label: "住所", type: "text" },
  { name: "is_free", label: "無料", type: "boolean" },
  { name: "fee_text", label: "料金", type: "textarea" },
  { name: "audiences", label: "対象者（1行に1つ）", type: "list" },
  { name: "official_url", label: "公式ページ", type: "url" },
  { name: "application_url", label: "申込ページ", type: "url" },
];

export const AMENITY_FIELDS = [
  { name: "wifi", label: "Wi-Fi" },
  { name: "power", label: "電源" },
  { name: "parking", label: "駐車場" },
  { name: "food_allowed", label: "飲食" },
  { name: "private_room", label: "個室" },
  { name: "meeting_room", label: "会議室" },
  { name: "playground", label: "遊具" },
  { name: "sandbox", label: "砂場" },
] as const;

export function editableFields(kind: EntityKind): FieldSpec[] {
  return [...COMMON, ...(kind === "event" ? EVENT : PLACE)];
}

export interface Occurrence {
  starts_on: string;
  ends_on: string;
  start_time: string | null;
  end_time: string | null;
}

const DATE = String.raw`(\d{4}-\d{2}-\d{2})`;
const TIME = String.raw`(\d{1,2}:\d{2})`;
const OCCURRENCE_LINE = new RegExp(String.raw`^${DATE}(?:\s*〜\s*${DATE})?(?:\s+${TIME}(?:\s*-\s*${TIME})?)?$`);

function pad(time: string): string {
  const [h, m] = time.split(":");
  return `${h.padStart(2, "0")}:${m}:00`;
}

function validDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseOccurrences(text: string): { occurrences: Occurrence[]; errors: string[] } {
  const occurrences: Occurrence[] = [];
  const errors: string[] = [];
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .forEach((line, index) => {
      const match = OCCURRENCE_LINE.exec(line);
      if (!match || !validDate(match[1]) || (match[2] && !validDate(match[2]))) {
        errors.push(`${index + 1}行目「${line}」を日付として読めません`);
        return;
      }
      const [, start, end, from, to] = match;
      if (end && end < start) {
        errors.push(`${index + 1}行目の終わりの日が始まりの日より前です`);
        return;
      }
      occurrences.push({
        starts_on: start,
        ends_on: end ?? start,
        start_time: from ? pad(from) : null,
        end_time: to ? pad(to) : null,
      });
    });
  return { occurrences, errors };
}

export function formatOccurrences(occurrences: readonly Occurrence[]): string {
  return occurrences
    .map((o) => {
      const days = o.ends_on && o.ends_on !== o.starts_on ? `${o.starts_on}〜${o.ends_on}` : o.starts_on;
      const time = o.start_time ? ` ${o.start_time.slice(0, 5)}${o.end_time ? `-${o.end_time.slice(0, 5)}` : ""}` : "";
      return days + time;
    })
    .join("\n");
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function withLineFeeds(value: string): string {
  return value.replace(/\r\n?/g, "\n");
}

function asSentBy(type: FieldSpec["type"], value: unknown): unknown {
  if (typeof value !== "string") return value;
  return (type === "textarea" ? withLineFeeds(value) : value.replace(/[\r\n]/g, "")).trim() || null;
}

function occurrenceLines(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return formatOccurrences(value as Occurrence[])
    .split("\n")
    .filter(Boolean)
    .sort();
}

function sameOccurrences(a: unknown, b: unknown): boolean {
  return sameValue(occurrenceLines(a), occurrenceLines(b));
}

export interface ParsedChanges {
  changes: Changes;
  errors: string[];
}

type FormValues = { get(name: string): FormDataEntryValue | null };

function text(form: FormValues, name: string): string | null {
  const value = form.get(name);
  if (typeof value !== "string") return null;
  return withLineFeeds(value).trim() || null;
}

export function changesFromForm(kind: EntityKind, form: FormValues, before: Snapshot): ParsedChanges {
  const changes: Changes = {};
  const errors: string[] = [];
  for (const field of editableFields(kind)) {
    if (field.type === "amenities") {
      const current = (before.amenities ?? {}) as Record<string, string>;
      const next: Record<string, string> = {};
      for (const amenity of AMENITY_FIELDS) {
        const value = text(form, `amenity.${amenity.name}`);
        if (value === "yes" || value === "no" || value === "unknown") {
          if ((current[amenity.name] ?? "unknown") !== value) next[amenity.name] = value;
        }
      }
      if (Object.keys(next).length) changes.amenities = next;
      continue;
    }
    if (form.get(field.name) === null && field.type !== "boolean") continue;
    let value: unknown;
    if (field.type === "occurrences") {
      const parsed = parseOccurrences(String(form.get(field.name) ?? ""));
      errors.push(...parsed.errors);
      value = parsed.occurrences;
    } else if (field.type === "boolean") {
      const raw = text(form, field.name);
      if (raw === null && form.get(field.name) === null) continue;
      value = raw === "true" ? true : raw === "false" ? false : null;
    } else if (field.type === "number") {
      const raw = text(form, field.name);
      const number = raw === null ? null : Number(raw);
      if (number !== null && Number.isNaN(number)) {
        errors.push(`${field.label}は数で入れてください`);
        continue;
      }
      value = number;
    } else if (field.type === "list") {
      value = String(form.get(field.name) ?? "")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    } else if (field.type === "url") {
      value = text(form, field.name);
      if (value !== null && !/^https?:\/\//.test(String(value))) {
        errors.push(`${field.label}は http:// か https:// で始まるURLを入れてください`);
        continue;
      }
    } else {
      value = text(form, field.name);
    }
    if (field.name === "name" && value === null) {
      errors.push("名称は空にできません");
      continue;
    }
    const same =
      field.type === "occurrences"
        ? sameOccurrences(before[field.name], value)
        : sameValue(asSentBy(field.type, before[field.name]), value);
    if (!same) changes[field.name] = value;
  }
  if (("latitude" in changes) !== ("longitude" in changes)) {
    if ("latitude" in changes) changes.longitude = form.get("longitude") ? Number(form.get("longitude")) : null;
    else changes.latitude = form.get("latitude") ? Number(form.get("latitude")) : null;
  }
  return { changes, errors };
}
