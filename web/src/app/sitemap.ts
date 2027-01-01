import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { connection } from "next/server";
import { regionPath, regionTotal, summarize } from "@/lib/regions";
import { FACILITY_INDEX_PATH } from "@/lib/facilities";
import { PARK_MAP_PATH } from "@/lib/parks/parks";
import { eventPath, placePath } from "@/lib/search/mappers";
import { parseEventQuery, parsePlaceQuery } from "@/lib/search/params";
import { PLACE_KINDS } from "@/lib/places";
import { contentChangedAt, listCategories, listIndexableEntities, listRegions, regionCounts, searchEvents, searchPlaces } from "@/lib/search/repository";
import { SEASON_GUIDES, seasonPath } from "@/lib/seasons";
import { INDEX_THRESHOLDS, absoluteUrl, meetsThreshold, regionListIndexable } from "@/lib/seo/config";
import { detailLastmod } from "@/lib/seo/lastmod";
import { REGION_SUMMARIES_CHANGED_ON } from "@/site/changed-on";

async function regionEntries(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [];
  for (const region of await listRegions()) {
    const summaries = summarize(await regionCounts(region.slug));
    if (meetsThreshold(regionTotal(summaries), INDEX_THRESHOLDS.areaSummary)) {
      entries.push({ url: absoluteUrl(regionPath(region.slug)), lastModified: REGION_SUMMARIES_CHANGED_ON });
    }
    for (const summary of summaries) {
      if (regionListIndexable({ regionType: region.region_type, kind: summary.kind.kind, count: summary.total })) {
        entries.push({ url: absoluteUrl(regionPath(region.slug, summary.kind.segment)) });
      }
      for (const category of summary.categories) {
        if (regionListIndexable({ regionType: region.region_type, kind: summary.kind.kind, category: category.slug, count: category.count })) {
          entries.push({ url: absoluteUrl(regionPath(region.slug, summary.kind.segment, category.slug)) });
        }
      }
    }
  }
  return entries;
}

async function landingUrls(now: Date): Promise<string[]> {
  const lists = [
    { path: "/events", kind: "event", total: (slug: string) => searchEvents(parseEventQuery({ category: slug }), now, 1) },
    ...(["facility", "spot", "workspace"] as const).map((kind) => ({
      path: PLACE_KINDS[kind].path,
      kind,
      total: (slug: string) => searchPlaces(kind, parsePlaceQuery({ category: slug }), 1),
    })),
  ];
  const urls: string[] = [];
  if ((await searchEvents(parseEventQuery({ date: "weekend" }), now, 1)).total > 0) urls.push("/events?date=weekend");
  if ((await searchEvents(parseEventQuery({ date: "weekend", category: "kids" }), now, 1)).total > 0) urls.push("/events?date=weekend&category=kids");
  if ((await searchPlaces("spot", parsePlaceQuery({ category: "park" }), 1)).total > 0) urls.push(PARK_MAP_PATH);
  if ((await searchPlaces("facility", parsePlaceQuery({}), 1)).total > 0) urls.push(FACILITY_INDEX_PATH);
  for (const list of lists) {
    for (const category of await listCategories(list.kind)) {
      if ((await list.total(category.slug)).total > 0) urls.push(`${list.path}?category=${category.slug}`);
    }
  }
  return urls;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  return currentSitemap();
}

async function currentSitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache: remote";
  cacheLife("hours");
  const now = new Date();
  const [entities, changedAt, regions, landings] = await Promise.all([listIndexableEntities(), contentChangedAt(), regionEntries(), landingUrls(now)]);
  return [
    ...["/", "/events", "/calendar", "/facilities", "/spots", "/workspaces", "/areas", "/seasons"].map((path) => ({ url: absoluteUrl(path) })),
    ...SEASON_GUIDES.map((guide) => ({ url: absoluteUrl(seasonPath(guide)), lastModified: guide.checkedAt })),
    ...landings.map((path) => ({ url: absoluteUrl(path).replaceAll("&", "&amp;") })),
    ...regions,
    ...entities.map((entity) => ({
      url: absoluteUrl(entity.kind === "event" ? eventPath(entity.public_id) : placePath(entity.kind, entity.public_id)),
      lastModified: detailLastmod(entity.kind, changedAt.get(entity.public_id), now),
    })),
  ];
}


