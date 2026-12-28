import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { Breadcrumb } from "@/components";
import { PARK_MAP_LABEL, PARK_MAP_PATH, type Park } from "@/lib/parks/parks";
import { PLACE_KINDS } from "@/lib/places";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG } from "@/lib/search/cache";
import { listParks } from "@/lib/search/repository";
import { breadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { regionMetadata } from "@/lib/seo/metadata";
import { ParkFinder } from "./ParkFinder";

const HEADING = "つくば周辺の公園マップ";
const BREADCRUMBS = [
  { label: "ホーム", href: "/" },
  { label: PLACE_KINDS.spot.label, href: PLACE_KINDS.spot.path },
  { label: PARK_MAP_LABEL },
];

export function parkMapMetadata(count: number): Metadata {
  return regionMetadata(
    PARK_MAP_PATH,
    `${HEADING}（遊具・砂場・駐車場）`,
    `つくば市と周辺の市町村の公園${count > 0 ? `${count}件` : ""}の地図と一覧。遊具、砂場、駐車場の有無、無料かどうか、市町村で絞り込めます。`,
    count > 0,
  );
}

export function ParkMapContent({ parks }: { parks: readonly Park[] }) {
  return (
    <main className="app__main">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd(BREADCRUMBS, PARK_MAP_PATH)) }} />
      <Breadcrumb items={BREADCRUMBS} />
      <h1 className="app__page-title">{HEADING}</h1>
      {parks.length > 0 ? <ParkFinder parks={parks} /> : <p className="app__empty">公園はまだありません。</p>}
    </main>
  );
}

export async function ParkMapPage() {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  return <ParkMapContent parks={await listParks()} />;
}
