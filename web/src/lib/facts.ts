export function presentFacts<T extends { value: string | null | undefined }>(rows: readonly T[]): T[] {
  return rows.filter((row) => typeof row.value === "string" && row.value.trim() !== "");
}
