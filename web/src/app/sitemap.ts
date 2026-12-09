import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { regionPath, regionTotal, summarize } from "@/lib/regions";
import { eventPath, placePath } from "@/lib/search/mappers";
import { listIndexableEntities, listRegions, regionCounts } from "@/lib/search/repository";
import { INDEX_THRESHOLDS, absoluteUrl, meetsThreshold } from "@/lib/seo/config";

async function regionUrls(): Promise<string[]> {
  const urls: string[] = [];
  for (const region of await listRegions()) {
    const summaries = summarize(await regionCounts(region.slug));
    if (meetsThreshold(regionTotal(summaries), INDEX_THRESHOLDS.areaSummary)) urls.push(regionPath(region.slug));
    for (const summary of summaries) {
      if (meetsThreshold(summary.total, INDEX_THRESHOLDS.areaKindList)) {
        urls.push(regionPath(region.slug, summary.kind.segment));
      }
      for (const category of summary.categories) {
        if (meetsThreshold(category.count, INDEX_THRESHOLDS.areaKindList)) {
          urls.push(regionPath(region.slug, summary.kind.segment, category.slug));
        }
      }
    }
  }
  return urls;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("hours");
  const [entities, regions] = await Promise.all([listIndexableEntities(), regionUrls()]);
  return [
    ...["/", "/events", "/facilities", "/spots", "/areas"].map((path) => ({ url: absoluteUrl(path) })),
    ...regions.map((path) => ({ url: absoluteUrl(path) })),
    ...entities.map((entity) => ({
      url: absoluteUrl(entity.kind === "event" ? eventPath(entity.public_id) : placePath(entity.kind, entity.public_id)),
      lastModified: entity.last_verified_at ?? undefined,
    })),
  ];
}


