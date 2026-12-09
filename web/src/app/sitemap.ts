import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { eventPath, placePath } from "@/lib/search/mappers";
import { listIndexableEntities } from "@/lib/search/repository";
import { absoluteUrl } from "@/lib/seo/config";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("hours");
  const entities = await listIndexableEntities();
  return [
    { url: absoluteUrl("/") },
    { url: absoluteUrl("/events") },
    { url: absoluteUrl("/facilities") },
    { url: absoluteUrl("/spots") },
    ...entities.map((entity) => ({
      url: absoluteUrl(entity.kind === "event" ? eventPath(entity.public_id) : placePath(entity.kind, entity.public_id)),
      lastModified: entity.last_verified_at ?? undefined,
    })),
  ];
}
