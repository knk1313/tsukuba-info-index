import { AreaLinks as Links } from "@/area/AreaLinks";
import { regionPath } from "@/lib/regions";

export function AreaLinks({ areas, segment }: { areas: readonly { slug: string; name: string }[]; segment: string }) {
  return <Links areas={areas.map(({ slug, name }) => ({ key: slug, name, href: regionPath(slug, segment) }))} />;
}
