import type { Provenance, ReviewItem, Revision, RevisionChange } from "@/components";
import { AMENITY_FIELDS, editableFields, formatOccurrences, type EntityKind, type Occurrence } from "./changes";

const PROVENANCE: Record<string, Provenance> = {
  ai: "ai",
  rule: "auto",
  open_data: "opendata",
  human: "human",
  system: "system",
};

export function provenanceOf(by: unknown): Provenance {
  return PROVENANCE[String(by)] ?? "system";
}

const AMENITY_VALUE: Record<string, string> = { yes: "あり", no: "なし", unknown: "不明" };

export type ValueLabels = Readonly<Record<string, Readonly<Record<string, string>>>>;

const EVENT_STATUS_LABELS: Record<string, string> = {
  scheduled: "開催予定",
  cancelled: "中止",
  postponed: "日程変更",
  unknown: "不明",
};

export function displayValue(field: string, value: unknown, labels: ValueLabels = {}): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (field === "occurrences") {
    const text = formatOccurrences(value as Occurrence[]);
    return text ? text.split("\n").join("、") : null;
  }
  if (field === "event_status") return EVENT_STATUS_LABELS[String(value)] ?? String(value);
  if (labels[field]?.[String(value)]) return labels[field][String(value)];
  if (field === "amenities") {
    const entries = Object.entries(value as Record<string, string>);
    if (!entries.length) return null;
    return entries
      .map(([key, v]) => `${AMENITY_FIELDS.find((a) => a.name === key)?.label ?? key}：${AMENITY_VALUE[v] ?? v}`)
      .join("、");
  }
  if (typeof value === "boolean") return value ? "はい" : "いいえ";
  if (Array.isArray(value)) return value.length ? value.join("、") : null;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

const REQUIRED: Record<EntityKind, readonly string[]> = {
  event: ["name", "city_slug", "occurrences"],
  facility: ["name", "city_slug", "address"],
  spot: ["name", "city_slug", "address"],
  workspace: ["name", "city_slug", "address"],
};

export interface ReviewSource {
  kind: EntityKind;
  snapshot: Readonly<Record<string, unknown>>;
  origins: Readonly<Record<string, { by?: string } | undefined>>;
  labels?: ValueLabels;
  extraction: {
    method: string;
    output: Readonly<Record<string, unknown>>;
    evidence: Readonly<Record<string, string>>;
    documentUrl: string | null;
  } | null;
}

function evidenceFor(field: string, evidence: Readonly<Record<string, string>>): string | null {
  if (evidence[field]) return evidence[field];
  if (field === "occurrences") {
    const quotes = Object.entries(evidence)
      .filter(([key]) => key.startsWith("occurrences["))
      .map(([, quote]) => quote);
    return quotes.length ? quotes.join("\n") : null;
  }
  return null;
}

export function buildReviewItems(source: ReviewSource): ReviewItem[] {
  const { kind, snapshot, origins, extraction, labels = {} } = source;
  const flags = new Set(((extraction?.output.flags as string[] | undefined) ?? []).map(String));
  const extractionOrigin: Provenance = extraction
    ? extraction.method === "ai"
      ? "ai"
      : provenanceOf(origins.name?.by ?? "rule")
    : "system";
  const items: ReviewItem[] = [];
  for (const field of editableFields(kind)) {
    if (field.name === "latitude" || field.name === "longitude") continue;
    const current = displayValue(field.name, snapshot[field.name], labels);
    const incomingRaw = extraction ? extraction.output[field.name] : undefined;
    const incoming = extraction ? displayValue(field.name, incomingRaw, labels) : current;
    const required = REQUIRED[kind].includes(field.name);
    if (current === null && incoming === null && !required) continue;
    const mismatch = [...flags].some((flag) => flag === `evidence_mismatch:${field.name}` || flag.startsWith(`evidence_mismatch:${field.name}[`));
    const evidence = extraction ? evidenceFor(field.name, extraction.evidence) : null;
    items.push({
      key: field.name,
      label: field.label,
      current,
      incoming,
      source: origins[field.name]?.by ? provenanceOf(origins[field.name]?.by) : extractionOrigin,
      evidence,
      evidenceUrl: extraction?.documentUrl ?? null,
      evidenceFound:
        extraction?.method === "ai" && needsEvidence(field.name, extraction.output) && incoming !== null
          ? !mismatch && evidence !== null
          : null,
      required,
    });
  }
  return items;
}

const EVIDENCED_FIELDS = new Set([
  "name",
  "occurrences",
  "venue_name",
  "address",
  "fee_text",
  "is_free",
  "organizer_name",
  "application_url",
]);

function needsEvidence(field: string, output: Readonly<Record<string, unknown>>): boolean {
  if (field === "event_status") return output.event_status === "cancelled" || output.event_status === "postponed";
  return EVIDENCED_FIELDS.has(field);
}

export interface RevisionRow {
  id: string;
  actor: string;
  reason: string;
  created_at: string;
  changes: Record<string, { before?: unknown; after?: unknown } | unknown>;
}

const FIELD_LABELS: Record<string, string> = Object.fromEntries(
  (["event", "facility"] as EntityKind[]).flatMap((kind) => editableFields(kind).map((f) => [f.name, f.label])),
);

export function toRevision(row: RevisionRow, target?: string): Revision {
  const changes: RevisionChange[] = Object.entries(row.changes ?? {}).map(([field, change]) => {
    const value = (change ?? {}) as { before?: unknown; after?: unknown };
    const isPair = typeof change === "object" && change !== null && ("before" in value || "after" in value);
    return {
      field: FIELD_LABELS[field] ?? (field === "status" ? "公開状態" : field),
      before: isPair ? displayValue(field, value.before) : null,
      after: isPair ? displayValue(field, value.after) : displayValue(field, change),
    };
  });
  const reason = REASONS[row.reason] ?? row.reason;
  return {
    id: row.id,
    at: row.created_at,
    actor: provenanceOf(row.actor),
    reason: target ? `${target}：${reason}` : reason,
    changes,
  };
}

const REASONS: Record<string, string> = {
  created: "取り込み",
  "source changed": "取り込み元の変更",
  "corrected during review": "確認での修正",
  approved: "承認して公開",
  rejected: "却下",
  "edited by admin": "管理画面での修正",
  "not found in source": "取り込み元で見つからない",
  "found in source again": "取り込み元でまた見つかった",
  "classified by name": "名前からの分類",
  "classified by audience": "対象者からの分類",
  "located by address": "住所からの位置",
  "event ended": "イベントの終了",
  "event has new dates": "新しい開催日が入った",
  "merged as duplicate": "重複としてまとめた",
  "created by admin": "管理画面での登録",
};

export const REVIEW_REASON_LABELS: Record<string, string> = {
  new: "新規",
  important_change: "重要な変更",
  evidence_mismatch: "根拠の不一致",
  missing_required: "必須の項目が空",
  duplicate: "重複の疑い",
  stale: "古い可能性",
};

export const KIND_LABELS: Record<EntityKind, string> = {
  event: "イベント",
  facility: "公共施設",
  spot: "公園・スポット",
  workspace: "作業場所",
};

export const STATUS_LABELS: Record<string, string> = {
  discovered: "発見",
  extracted: "抽出済み",
  pending_review: "確認待ち",
  published: "公開",
  stale: "古い可能性",
  archived: "公開終了",
};

export interface JobRevisionRow extends RevisionRow {
  entity: { public_id: string; kind: string; name: string; status: string } | null;
}

export interface JobCreatedItem {
  id: string;
  name: string;
  href: string;
  kind: string;
  status: string;
}

export interface JobChangedItem {
  target: string;
  href: string;
  revision: Revision;
}

export function summarizeJobChanges(rows: readonly JobRevisionRow[]): { created: JobCreatedItem[]; changed: JobChangedItem[] } {
  const newestFirst = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const href = (row: JobRevisionRow) => `/admin/entities/${row.entity?.public_id ?? ""}`;
  return {
    created: newestFirst
      .filter((row) => row.reason === "created" && row.entity)
      .map((row) => ({
        id: row.id,
        name: row.entity!.name,
        href: href(row),
        kind: KIND_LABELS[row.entity!.kind as EntityKind] ?? row.entity!.kind,
        status: STATUS_LABELS[row.entity!.status] ?? row.entity!.status,
      })),
    changed: newestFirst
      .filter((row) => row.reason === "source changed" && row.entity)
      .map((row) => ({ target: row.entity!.name, href: href(row), revision: toRevision(row, row.entity!.name) })),
  };
}

export function intervalLabel(interval: string): string {
  const days = /(\d+)\s+days?/.exec(interval);
  const clock = /(\d+):(\d+):(\d+)/.exec(interval);
  const parts = [
    days && Number(days[1]) ? `${Number(days[1])}日` : "",
    clock && Number(clock[1]) ? `${Number(clock[1])}時間` : "",
    clock && Number(clock[2]) ? `${Number(clock[2])}分` : "",
  ].filter(Boolean);
  return parts.length ? parts.join("") : interval;
}

export function licenseLabel(license: string): string {
  return license.replace(/[（(][^）)]*[）)]\s*$/, "").trim();
}

const LINK_LABEL_LENGTH = 10;

export function linkLabel(text: string): string {
  const chars = Array.from(text);
  return chars.length > LINK_LABEL_LENGTH ? `${chars.slice(0, LINK_LABEL_LENGTH).join("")}…` : text;
}

export type SummaryFilter = "with" | "without";

export const SUMMARY_FILTER_OPTIONS = [
  { value: "", label: "すべて" },
  { value: "with", label: "あり" },
  { value: "without", label: "なし" },
];

export function parseSummaryFilter(value: string): SummaryFilter | undefined {
  return value === "with" || value === "without" ? value : undefined;
}
