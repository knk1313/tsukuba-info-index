export function presentFacts<T extends { value: string | null | undefined }>(rows: readonly T[]): T[] {
  return rows.filter((row) => typeof row.value === "string" && row.value.trim() !== "");
}

export interface EventFactsInput {
  schedules: readonly string[];
  extraCount: number;
  place: string;
  fee: string | null;
  feeNote: string | null;
  audiences: readonly string[];
}

export interface EventFact {
  term: string;
  value: string | null;
  note: string | null;
}

export function eventFacts(input: EventFactsInput): EventFact[] {
  return presentFacts([
    {
      term: "日時",
      value: input.schedules.length ? input.schedules.join("\n") : null,
      note: input.schedules.length && input.extraCount > 0 ? `ほか${input.extraCount}回` : null,
    },
    { term: "場所", value: input.place || null, note: null },
    { term: "料金", value: input.fee, note: input.feeNote && input.feeNote !== input.fee ? input.feeNote : null },
    { term: "対象", value: input.audiences.length ? input.audiences.join("、") : null, note: null },
  ]);
}
