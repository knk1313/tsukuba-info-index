import { REGION_KINDS, summarize } from "../regions";
import type { RegionCount } from "../search/repository";

const SLUG = /^[a-z0-9-]{1,40}$/;

export interface RegionTarget {
  slug: string;
  segment?: string;
  category?: string;
}

export function regionTarget(pathname: string): RegionTarget | null {
  const [section, slug, segment, category, ...rest] = pathname.split("/").filter(Boolean);
  if (section !== "areas" || slug === undefined || rest.length > 0 || !SLUG.test(slug)) return null;
  if (segment === undefined) return { slug };
  if (!REGION_KINDS.some((kind) => kind.segment === segment)) return null;
  if (category === undefined) return { slug, segment };
  return SLUG.test(category) ? { slug, segment, category } : null;
}

export function regionCategoryKeys(counts: readonly RegionCount[]): string[] {
  return summarize(counts).flatMap((summary) => summary.categories.map((c) => `${summary.kind.segment}/${c.slug}`));
}

export interface RegionGateOptions {
  ttlMs: number;
  failureCooldownMs: number;
  now: () => number;
}

function remembering<V>(
  load: (key: string) => Promise<V>,
  { ttlMs, failureCooldownMs, now }: RegionGateOptions,
): (key: string) => Promise<V | undefined> {
  const kept = new Map<string, { value: V; until: number }>();
  let skipUntil = 0;
  return async (key) => {
    const known = kept.get(key);
    if (known && now() < known.until) return known.value;
    if (now() < skipUntil) return known?.value;
    try {
      const value = await load(key);
      kept.set(key, { value, until: now() + ttlMs });
      return value;
    } catch {
      skipUntil = now() + failureCooldownMs;
      return known?.value;
    }
  };
}

export interface RegionLoaders {
  slugs: () => Promise<string[]>;
  categories: (slug: string) => Promise<string[]>;
}

export function createRegionGate(
  loaders: RegionLoaders,
  options: RegionGateOptions,
): (target: RegionTarget) => Promise<boolean> {
  const slugs = remembering(() => loaders.slugs(), options);
  const categories = remembering(loaders.categories, options);
  return async ({ slug, segment, category }) => {
    const regions = await slugs("");
    if (!regions) return true;
    if (!regions.includes(slug)) return false;
    if (!segment || !category) return true;
    const keys = await categories(slug);
    return keys ? keys.includes(`${segment}/${category}`) : true;
  };
}
