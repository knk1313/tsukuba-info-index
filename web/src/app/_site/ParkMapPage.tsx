import { GuideNote, JumpLink, PageTitle } from "@/area/PageText";
import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { Suspense } from "react";
import { Breadcrumb } from "@/components";
import { LIST_2018_URL, PLAN_URL, hasCheckedPlay, withCheckedPlay } from "@/lib/parks/checked-play";
import { PARK_MAP_LABEL, PARK_MAP_PATH, type Park } from "@/lib/parks/parks";
import { PLACE_KINDS } from "@/lib/places";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG } from "@/lib/search/cache";
import { listParks } from "@/lib/search/repository";
import { breadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { regionMetadata } from "@/lib/seo/metadata";
import { GoToHash } from "./GoToHash";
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

function CheckedPlayCredit() {
  return (
    <GuideNote>
      つくば市の遊具と砂場は、市の
      <JumpLink href={PLAN_URL}>「公園施設長寿命化計画」</JumpLink>
      （2025年）と
      <JumpLink href={LIST_2018_URL}>「遊具のある公園一覧」</JumpLink>
      （2018年時点）などから作成（
      <JumpLink href="https://creativecommons.org/licenses/by/4.0/deed.ja">CC BY 4.0を加工</JumpLink>
      ）。
    </GuideNote>
  );
}

export function ParkMapContent({ parks }: { parks: readonly Park[] }) {
  return (
    <main className="app__main">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd(BREADCRUMBS, PARK_MAP_PATH)) }} />
      <Breadcrumb items={BREADCRUMBS} />
      <PageTitle>{HEADING}</PageTitle>
      {parks.length > 0 ? (
        <ParkFinder parks={withCheckedPlay(parks)}>{hasCheckedPlay(parks) && <CheckedPlayCredit />}</ParkFinder>
      ) : (
        <EmptyState>公園はまだありません。</EmptyState>
      )}
    </main>
  );
}

export function ParkMapPage() {
  return (
    <Suspense
      fallback={
        <main className="app__main">
          <EmptyState>公園を読み込んでいます</EmptyState>
        </main>
      }
    >
      <CurrentParkMap />
    </Suspense>
  );
}

async function CurrentParkMap() {
  await connection();
  return (
    <>
      <CachedParkMap />
      <GoToHash />
    </>
  );
}

async function CachedParkMap() {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  return <ParkMapContent parks={await listParks()} />;
}
