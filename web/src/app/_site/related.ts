import { getEventStatus } from "@/components";
import { toEventSummary } from "@/lib/search/mappers";

export const RELATED_SHOWN = 6;
export const RELATED_CANDIDATES = 100;

export function relatedRows<T extends { public_id: string }>(rows: readonly T[], currentId: string): T[] {
  const at = rows.findIndex((row) => row.public_id === currentId);
  const others = at < 0 ? rows : [...rows.slice(at + 1), ...rows.slice(0, at)];
  return others.slice(0, RELATED_SHOWN);
}

export function notYetOver<T extends Parameters<typeof toEventSummary>[0]>(rows: readonly T[], now: string): T[] {
  return rows.filter((row) => getEventStatus(toEventSummary(row), now) !== "ended");
}
