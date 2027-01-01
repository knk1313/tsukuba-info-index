import { heldDaysUnknown, isHttpUrl, type EventSchedule } from "@/components";
import { formatEventSchedule } from "@/components/format";
import { feeDetail } from "./fee";
import { eventSchedule, wholeRun, type OccurrenceTimes } from "./search/mappers";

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

export function heldDaysNote({ schedule, officialUrl, open }: { schedule: EventSchedule | null; officialUrl: string | null; open: boolean }): string | null {
  if (!open || !heldDaysUnknown(schedule)) return null;
  return `期間中、毎日開かれるとは限りません。${isHttpUrl(officialUrl) ? "開催日は公式サイトで確かめてください。" : ""}`;
}

export function occurrenceText(o: OccurrenceTimes): string | null {
  return formatEventSchedule(eventSchedule(o.starts_on, o.ends_on, o.start_time, o.end_time));
}

const SESSIONS_IN_A_RESULT = 3;

export function searchDateText(occurrences: readonly OccurrenceTimes[], now: Date): string | null {
  const run = wholeRun(occurrences, now);
  if (!run) return null;
  const sessions = occurrences
    .filter((o) => o.starts_on === run.starts_on && o.ends_on === run.ends_on && o.start_time)
    .sort((a, b) => (a.start_time ?? "").localeCompare(b.start_time ?? ""));
  if (run.starts_on !== run.ends_on || !sessions.length) return occurrenceText(run);
  const day = occurrenceText({ ...run, start_time: null, end_time: null });
  const hours = [...new Set(sessions.map((o) => occurrenceText(o)?.replace(`${day} `, "")))];
  const rest = hours.length - SESSIONS_IN_A_RESULT;
  return `${day} ${hours.slice(0, SESSIONS_IN_A_RESULT).join("、")}${rest > 0 ? `（ほか${rest}回）` : ""}`;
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
