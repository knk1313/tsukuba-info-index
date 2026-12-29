import { tokyoToday } from "../search/dates";
import type { BloomRow } from "./types";

const THIRDS = ["上", "中", "下"] as const;
const WRITTEN = /^(\d{1,2})月([上中下])旬(?:〜(?:(\d{1,2})月)?([上中下])旬)?$/;

export interface ThirdsPeriod {
  from: number;
  to: number;
}

export interface BandRow extends BloomRow {
  start: number;
  length: number;
  on: boolean;
}

export interface BloomBandData {
  months: { month: number; thirds: string[] }[];
  count: number;
  today: number | null;
  rows: BandRow[];
}

const indexOf = (month: number, third: string) => (month - 1) * 3 + THIRDS.findIndex((name) => name === third);
const monthOf = (index: number) => Math.floor(index / 3) + 1;

export function readThirds(text: string): ThirdsPeriod | null {
  const found = WRITTEN.exec(text);
  if (!found) return null;
  const [, month, third, endMonth = month, endThird = third] = found;
  if ([month, endMonth].some((value) => Number(value) < 1 || Number(value) > 12)) return null;
  const from = indexOf(Number(month), third);
  const to = indexOf(Number(endMonth), endThird);
  return from <= to ? { from, to } : null;
}

function thirdsUntil(now: Date): number {
  const [year, month, day] = tokyoToday(now).split("-").map(Number);
  const third = Math.min(Math.floor((day - 1) / 10), 2);
  const days = third < 2 ? 10 : new Date(Date.UTC(year, month, 0)).getUTCDate() - 20;
  return (month - 1) * 3 + third + (day - 1 - third * 10) / days;
}

export function bloomBand(rows: readonly BloomRow[], now: Date): BloomBandData | null {
  const read = rows.flatMap((row) => {
    const period = readThirds(row.when);
    return period ? [{ row, ...period }] : [];
  });
  if (read.length === 0 || read.length < rows.length) return null;
  const first = Math.min(...read.map(({ from }) => from));
  const lastMonth = monthOf(Math.max(...read.map(({ to }) => to)));
  const count = lastMonth * 3 - first;
  const passed = thirdsUntil(now);
  const months = Array.from({ length: lastMonth - monthOf(first) + 1 }, (_, i) => ({
    month: monthOf(first) + i,
    thirds: i === 0 ? THIRDS.slice(first % 3) : [...THIRDS],
  }));
  return {
    months,
    count,
    today: passed >= first && passed < first + count ? passed - first : null,
    rows: read.map(({ row, from, to }) => ({ ...row, start: from - first, length: to - from + 1, on: from <= passed && passed < to + 1 })),
  };
}
