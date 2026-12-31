import { SITE } from "../../site";
import type { SectionKind } from "../../site/sections";

export const SITE_NAME = SITE.name;

const FREE_HOST = "vercel.app";

export const INDEX_THRESHOLDS = {
  areaSummary: 10,
  areaKindList: 5,
  cityEventList: 1,
} as const;

export const OG_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: SITE_NAME } as const;

export function siteUrl(env: Record<string, string | undefined> = process.env): string {
  const onVercel = env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined;
  return (env.SITE_URL?.trim() || SITE.ownUrl || onVercel || SITE.defaultUrl).replace(/\/+$/, "");
}

export function openToSearchEngines(env: Record<string, string | undefined> = process.env): boolean {
  if (SITE.ownUrl) return true;
  const { protocol, hostname } = new URL(siteUrl(env));
  return protocol === "https:" && !hostname.endsWith(`.${FREE_HOST}`);
}

export function absoluteUrl(path: string): string {
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

export function meetsThreshold(count: number, threshold: number): boolean {
  return count >= threshold;
}

export interface RegionList {
  regionType: "city" | "area";
  kind: SectionKind;
  category?: string;
  count: number;
}

export function regionListIndexable({ regionType, kind, category, count }: RegionList): boolean {
  const cityEvents = regionType === "city" && kind === "event" && !category;
  return meetsThreshold(count, cityEvents ? INDEX_THRESHOLDS.cityEventList : INDEX_THRESHOLDS.areaKindList);
}
