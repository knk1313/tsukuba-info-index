export const SITE_NAME = "つくばについて";

export const INDEX_THRESHOLDS = {
  areaSummary: 10,
  areaKindList: 5,
} as const;

export const OG_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: "つくばについて" } as const;

export function siteUrl(): string {
  return (process.env.SITE_URL ?? "https://tsukuba-about.com").replace(/\/+$/, "");
}

export function absoluteUrl(path: string): string {
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

export function meetsThreshold(count: number, threshold: number): boolean {
  return count >= threshold;
}
