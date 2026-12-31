import { PageTitle } from "@/area/PageText";
import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { EventCard, PlaceCard } from "@/components";
import { toEventSummary, toPlaceSummary } from "@/lib/search/mappers";
import { parseEventQuery, parsePlaceQuery, type RawParams } from "@/lib/search/params";
import { searchEvents, searchPlaces } from "@/lib/search/repository";
import { CardGrid } from "@/area/CardGrid";
import { EmptyState } from "@/area/EmptyState";
import { PageSection } from "@/area/Sections";

export const metadata: Metadata = {
  title: "キーワードで探す | つくばについて",
  robots: { index: false, follow: true },
};

const SECTION_SIZE = 6;

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <main className="app__main">
      <Suspense fallback={<EmptyState>探しています</EmptyState>}>
        <SearchResults searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function SearchResults({ searchParams }: { searchParams: Promise<RawParams> }) {
  await connection();
  const params = await searchParams;
  const eventQuery = parseEventQuery({ q: params.q });
  const placeQuery = parsePlaceQuery({ q: params.q });
  const keyword = eventQuery.q;
  if (!keyword) {
    return (
      <>
        <PageTitle>キーワードで探す</PageTitle>
        <EmptyState>キーワードを入れてください。</EmptyState>
      </>
    );
  }
  const now = new Date();
  const [events, places, spots, workspaces] = await Promise.all([
    searchEvents(eventQuery, now, SECTION_SIZE),
    searchPlaces("facility", placeQuery, SECTION_SIZE),
    searchPlaces("spot", placeQuery, SECTION_SIZE),
    searchPlaces("workspace", placeQuery, SECTION_SIZE),
  ]);
  const encoded = encodeURIComponent(keyword);
  return (
    <>
      <PageTitle>「{keyword}」の検索結果</PageTitle>
      <PageSection heading={<>イベント（{events.total}件）</>} links={events.total > SECTION_SIZE ? [{ label: "すべて見る", href: `/events?q=${encoded}` }] : []}>
        {events.items.length === 0 ? (
          <EmptyState>
            合うイベントはありません。<Link href="/events">すべてのイベント</Link>
          </EmptyState>
        ) : (
          <CardGrid>
            {events.items.map((row) => (
              <EventCard key={row.public_id} event={toEventSummary(row)} now={now.toISOString()} headingLevel={3} />
            ))}
          </CardGrid>
        )}
      </PageSection>
      <PageSection heading={<>公共施設（{places.total}件）</>} links={places.total > SECTION_SIZE ? [{ label: "すべて見る", href: `/facilities?q=${encoded}` }] : []}>
        {places.items.length === 0 ? (
          <EmptyState>
            合う施設はありません。<Link href="/facilities">すべての公共施設</Link>
          </EmptyState>
        ) : (
          <CardGrid>
            {places.items.map((row) => (
              <PlaceCard key={row.public_id} place={toPlaceSummary(row, "facility")} headingLevel={3} />
            ))}
          </CardGrid>
        )}
      </PageSection>
      <PageSection heading={<>公園・スポット（{spots.total}件）</>} links={spots.total > SECTION_SIZE ? [{ label: "すべて見る", href: `/spots?q=${encoded}` }] : []}>
        {spots.items.length === 0 ? (
          <EmptyState>
            合う公園・スポットはありません。<Link href="/spots">すべての公園・スポット</Link>
          </EmptyState>
        ) : (
          <CardGrid>
            {spots.items.map((row) => (
              <PlaceCard key={row.public_id} place={toPlaceSummary(row, "spot")} headingLevel={3} />
            ))}
          </CardGrid>
        )}
      </PageSection>
      <PageSection heading={<>作業場所（{workspaces.total}件）</>} links={workspaces.total > SECTION_SIZE ? [{ label: "すべて見る", href: `/workspaces?q=${encoded}` }] : []}>
        {workspaces.items.length === 0 ? (
          <EmptyState>
            合う作業場所はありません。<Link href="/workspaces">すべての作業場所</Link>
          </EmptyState>
        ) : (
          <CardGrid>
            {workspaces.items.map((row) => (
              <PlaceCard key={row.public_id} place={toPlaceSummary(row, "workspace")} headingLevel={3} />
            ))}
          </CardGrid>
        )}
      </PageSection>
    </>
  );
}
