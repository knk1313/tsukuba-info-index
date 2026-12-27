import type { Region, RegionCount } from "./search/repository";

export const REGION_KINDS = [
  { segment: "events", kind: "event", label: "イベント" },
  { segment: "facilities", kind: "facility", label: "公共施設" },
  { segment: "spots", kind: "spot", label: "公園・スポット" },
  { segment: "workspaces", kind: "workspace", label: "作業場所" },
] as const;

export type RegionKind = (typeof REGION_KINDS)[number];

export function regionKind(segment: string): RegionKind | null {
  return REGION_KINDS.find((k) => k.segment === segment) ?? null;
}

export function listLabel(kind: RegionKind, categoryName: string | null | undefined): string {
  if (!categoryName) return kind.label;
  return kind.kind === "event" && !categoryName.endsWith(kind.label) ? `${categoryName}の${kind.label}` : categoryName;
}

export function regionPath(slug: string, segment?: string, category?: string): string {
  return ["/areas", slug, segment, category].filter(Boolean).join("/");
}

export function scopeFor(region: Pick<Region, "slug" | "region_type">): { cities: string[]; areas: string[] } {
  return region.region_type === "city" ? { cities: [region.slug], areas: [] } : { cities: [], areas: [region.slug] };
}

export interface KindSummary {
  kind: RegionKind;
  total: number;
  categories: { slug: string; name: string; count: number }[];
}

export function regionListLabel(summary: KindSummary, categoryName?: string | null): string {
  const { kind, total, categories } = summary;
  const covered = categories.reduce((sum, c) => sum + c.count, 0) === total;
  const named = categories.length > 0 && categories.length <= 2 && categories.every((c) => c.slug !== "other");
  if (kind.kind !== "workspace" || categoryName || !covered || !named) return listLabel(kind, categoryName);
  return [...categories]
    .sort((a, b) => b.count - a.count)
    .map((c) => c.name)
    .join("・");
}

export function summarize(counts: readonly RegionCount[]): KindSummary[] {
  return REGION_KINDS.map((kind) => {
    const rows = counts.filter((c) => c.kind === kind.kind);
    return {
      kind,
      total: rows.reduce((sum, c) => sum + Number(c.count), 0),
      categories: rows
        .filter((c): c is RegionCount & { category_slug: string; category_name: string } =>
          Boolean(c.category_slug && c.category_name),
        )
        .map((c) => ({ slug: c.category_slug, name: c.category_name, count: Number(c.count) })),
    };
  });
}

export async function withRecords<T extends { slug: string }>(
  regions: readonly T[],
  loadCounts: (slug: string) => Promise<RegionCount[]>,
  chosen: readonly string[] = [],
): Promise<(T & { total: number })[]> {
  const totals = await Promise.all(regions.map(async (r) => regionTotal(summarize(await loadCounts(r.slug)))));
  return regions.map((r, index) => ({ ...r, total: totals[index] })).filter((r) => r.total > 0 || chosen.includes(r.slug));
}

export function regionTotal(summaries: readonly KindSummary[]): number {
  return summaries.reduce((sum, s) => sum + s.total, 0);
}
