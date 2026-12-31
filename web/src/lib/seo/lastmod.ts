import { tokyoToday } from "../search/dates";
import type { IndexableEntity } from "../search/repository";

export const DETAIL_PAGES_CHANGED_ON: Record<IndexableEntity["kind"], string> = {
  event: "2026-12-28",
  facility: "2026-12-29",
  spot: "2026-12-29",
  workspace: "2026-12-29",
};

export const REGION_SUMMARIES_CHANGED_ON = "2026-12-29";

export function detailLastmod(kind: IndexableEntity["kind"], recordChangedAt: string | undefined, now: Date): string | undefined {
  if (!recordChangedAt) return undefined;
  const pageChangedOn = DETAIL_PAGES_CHANGED_ON[kind];
  const pageCameLast = pageChangedOn <= tokyoToday(now) && pageChangedOn >= tokyoToday(new Date(recordChangedAt));
  return pageCameLast ? pageChangedOn : recordChangedAt;
}
