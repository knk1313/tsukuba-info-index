import { tokyoToday } from "../search/dates";
import type { BloomReport, BloomStage } from "./types";

export const BLOOM_STAGES: Readonly<Record<BloomStage, { mark: string; label: string }>> = {
  peak: { mark: "見", label: "見ごろ・満開" },
  opening: { mark: "始", label: "咲き始め" },
  falling: { mark: "散", label: "散り始め" },
  bud: { mark: "蕾", label: "つぼみ" },
  over: { mark: "終", label: "終わり" },
};

const CURRENT_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const RANK = Object.keys(BLOOM_STAGES) as BloomStage[];

function daysAgo(date: string, now: Date): number {
  return (Date.parse(tokyoToday(now)) - Date.parse(date)) / DAY_MS;
}

export function firstCurrentDay(now: Date): string {
  return new Date(Date.parse(tokyoToday(now)) - CURRENT_DAYS * DAY_MS).toISOString().slice(0, 10);
}

export function currentReports(reports: readonly BloomReport[], now: Date): BloomReport[] {
  const newest = new Map<string, BloomReport>();
  for (const report of reports) {
    const age = daysAgo(report.date, now);
    if (age < 0 || age > CURRENT_DAYS) continue;
    const key = `${report.spot}/${report.variety ?? ""}`;
    const known = newest.get(key);
    if (!known || known.date <= report.date) newest.set(key, report);
  }
  return [...newest.values()];
}

export function currentBloom(reports: readonly BloomReport[], spot: string, now: Date): BloomReport | null {
  const own = currentReports(reports, now).filter((report) => report.spot === spot);
  return own.sort((a, b) => RANK.indexOf(a.stage) - RANK.indexOf(b.stage))[0] ?? null;
}
