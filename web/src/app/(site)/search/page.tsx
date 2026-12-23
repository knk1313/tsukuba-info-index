import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { EventCard, PlaceCard } from "@/components";
import { toEventSummary, toPlaceSummary } from "@/lib/search/mappers";
import { parseEventQuery, parsePlaceQuery, type RawParams } from "@/lib/search/params";
import { searchEvents, searchPlaces } from "@/lib/search/repository";

export const metadata: Metadata = {
  title: "キーワードで探す | つくばについて",
  robots: { index: false, follow: true },
};

const SECTION_SIZE = 6;

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <main className="app__main">
      <Suspense fallback={<p className="app__empty">探しています</p>}>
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
        <h1 className="app__page-title">キーワードで探す</h1>
        <p className="app__empty">上の検索欄にキーワードを入れてください。</p>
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
      <h1 className="app__page-title">「{keyword}」の検索結果</h1>
      <section className="app__section">
        <div className="app__section-head">
          <h2>イベント（{events.total}件）</h2>
          {events.total > SECTION_SIZE && <Link href={`/events?q=${encoded}`}>すべて見る</Link>}
        </div>
        {events.items.length === 0 ? (
          <p className="app__empty">
            合うイベントはありません。<Link href="/events">イベントの一覧</Link>で条件を変えて探せます。
          </p>
        ) : (
          <div className="app__event-grid">
            {events.items.map((row) => (
              <EventCard key={row.public_id} event={toEventSummary(row)} now={now.toISOString()} headingLevel={3} />
            ))}
          </div>
        )}
      </section>
      <section className="app__section">
        <div className="app__section-head">
          <h2>公共施設（{places.total}件）</h2>
          {places.total > SECTION_SIZE && <Link href={`/facilities?q=${encoded}`}>すべて見る</Link>}
        </div>
        {places.items.length === 0 ? (
          <p className="app__empty">
            合う施設はありません。<Link href="/facilities">公共施設の一覧</Link>で条件を変えて探せます。
          </p>
        ) : (
          <div className="app__event-grid">
            {places.items.map((row) => (
              <PlaceCard key={row.public_id} place={toPlaceSummary(row, "facility")} headingLevel={3} />
            ))}
          </div>
        )}
      </section>
      <section className="app__section">
        <div className="app__section-head">
          <h2>公園・スポット（{spots.total}件）</h2>
          {spots.total > SECTION_SIZE && <Link href={`/spots?q=${encoded}`}>すべて見る</Link>}
        </div>
        {spots.items.length === 0 ? (
          <p className="app__empty">
            合う公園・スポットはありません。<Link href="/spots">公園・スポットの一覧</Link>で条件を変えて探せます。
          </p>
        ) : (
          <div className="app__event-grid">
            {spots.items.map((row) => (
              <PlaceCard key={row.public_id} place={toPlaceSummary(row, "spot")} headingLevel={3} />
            ))}
          </div>
        )}
      </section>
      <section className="app__section">
        <div className="app__section-head">
          <h2>作業場所（{workspaces.total}件）</h2>
          {workspaces.total > SECTION_SIZE && <Link href={`/workspaces?q=${encoded}`}>すべて見る</Link>}
        </div>
        {workspaces.items.length === 0 ? (
          <p className="app__empty">
            合う作業場所はありません。<Link href="/workspaces">作業場所の一覧</Link>で条件を変えて探せます。
          </p>
        ) : (
          <div className="app__event-grid">
            {workspaces.items.map((row) => (
              <PlaceCard key={row.public_id} place={toPlaceSummary(row, "workspace")} headingLevel={3} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
