import { DETAIL_PAGES_CHANGED_ON } from "@/site/changed-on";
import type { SectionKind } from "@/site/sections";
import { tokyoToday } from "../search/dates";

export function detailLastmod(kind: SectionKind, recordChangedAt: string | undefined, now: Date): string | undefined {
  if (!recordChangedAt) return undefined;
  const pageChangedOn = DETAIL_PAGES_CHANGED_ON[kind];
  const pageCameLast = pageChangedOn <= tokyoToday(now) && pageChangedOn >= tokyoToday(new Date(recordChangedAt));
  return pageCameLast ? pageChangedOn : recordChangedAt;
}
