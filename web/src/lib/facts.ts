import { heldDaysUnknown, isHttpUrl, type EventSchedule } from "@/components";

export function presentFacts<T extends { value: string | null | undefined }>(rows: readonly T[]): T[] {
  return rows.filter((row) => typeof row.value === "string" && row.value.trim() !== "");
}

export interface EventFactsInput {
  schedules: readonly string[];
  scheduleNote?: string | null;
  extraCount: number;
  place: string;
  fee: string | null;
  feeText: string | null;
  audiences: readonly string[];
  formerName?: string | null;
}

export interface EventFact {
  term: string;
  value: string | null;
  note: string | null;
  detail: string | null;
}

function feeDetail(label: string | null, text: string | null): string | null {
  const trimmed = text?.trim();
  if (!trimmed || trimmed === label) return null;
  if (label && trimmed.startsWith(label)) {
    const rest = trimmed.slice(label.length).trim();
    const unwrapped = /^（([\s\S]*)）$/.exec(rest)?.[1] ?? rest;
    return unwrapped.trim() || null;
  }
  return trimmed;
}

export function heldDaysNote({ schedule, officialUrl, open }: { schedule: EventSchedule | null; officialUrl: string | null; open: boolean }): string | null {
  if (!open || !heldDaysUnknown(schedule)) return null;
  return `期間中の毎日に開かれるとは限りません。${isHttpUrl(officialUrl) ? "開催日は公式サイトで確かめてください。" : ""}`;
}

export function eventFacts(input: EventFactsInput): EventFact[] {
  return presentFacts([
    {
      term: "日時",
      value: input.schedules.length ? input.schedules.join("\n") : null,
      note: input.schedules.length && input.extraCount > 0 ? `ほか${input.extraCount}回` : null,
      detail: input.scheduleNote ?? null,
    },
    { term: "場所", value: input.place || null, note: null, detail: null },
    { term: "料金", value: input.fee ?? input.feeText, note: null, detail: input.fee ? feeDetail(input.fee, input.feeText) : null },
    { term: "対象", value: input.audiences.length ? input.audiences.join("、") : null, note: null, detail: null },
    { term: "旧称", value: input.formerName ?? null, note: null, detail: null },
  ]);
}
