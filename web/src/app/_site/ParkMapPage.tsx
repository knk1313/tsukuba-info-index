import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { Breadcrumb } from "@/components";
import { LIST_2018_URL, PLAN_URL, hasCheckedPlay, withCheckedPlay } from "@/lib/parks/checked-play";
import { PARK_MAP_LABEL, PARK_MAP_PATH, type Park } from "@/lib/parks/parks";
import { PLACE_KINDS } from "@/lib/places";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG } from "@/lib/search/cache";
import { listParks } from "@/lib/search/repository";
import { breadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { regionMetadata } from "@/lib/seo/metadata";
import { ParkFinder } from "./ParkFinder";
import { EmptyState } from "@/area/EmptyState";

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

function CreditLink({ href, children }: { href: string; children: string }) {
  return (
    <a className="app__guide-jump" href={href} target="_blank" rel="noopener">
      {children}
    </a>
  );
}

function CheckedPlayCredit() {
  return (
    <p className="app__guide-note">
      つくば市の遊具と砂場は、市の
      <CreditLink href={PLAN_URL}>「公園施設長寿命化計画」</CreditLink>
      （2025年）と
      <CreditLink href={LIST_2018_URL}>「遊具のある公園一覧」</CreditLink>
      （2018年時点）などから作成（
      <CreditLink href="https://creativecommons.org/licenses/by/4.0/deed.ja">CC BY 4.0を加工</CreditLink>
      ）。
    </p>
  );
}

export function ParkMapContent({ parks }: { parks: readonly Park[] }) {
  return (
    <main className="app__main">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd(BREADCRUMBS, PARK_MAP_PATH)) }} />
      <Breadcrumb items={BREADCRUMBS} />
      <h1 className="app__page-title">{HEADING}</h1>
      {parks.length > 0 ? (
        <ParkFinder parks={withCheckedPlay(parks)}>{hasCheckedPlay(parks) && <CheckedPlayCredit />}</ParkFinder>
      ) : (
        <EmptyState>公園はまだありません。</EmptyState>
      )}
    </main>
  );
}

export async function ParkMapPage() {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  return <ParkMapContent parks={await listParks()} />;
}
