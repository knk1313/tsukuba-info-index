import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EventCard, PlaceCard } from "@/components";
import { toEventSummary, toPlaceSummary } from "@/lib/search/mappers";
import { parseEventQuery, parsePlaceQuery } from "@/lib/search/params";
import { listCategories, listCities, searchEvents, searchPlaces } from "@/lib/search/repository";
import { serializeJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";


export const metadata = { alternates: { canonical: "/" } };

const SECTION_SIZE = 6;

export default function HomePage() {
  return (
    <main className="app__main">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(websiteJsonLd()) }} />
      <h1 className="app__page-title app__home-title">
        つくば周辺の<wbr />
        イベントと施設を探す
      </h1>
      <Suspense fallback={<p className="app__empty">読み込んでいます</p>}>
        <HomeSections />
      </Suspense>
    </main>
  );
}

async function categoriesWithRecords<T>(categories: Promise<T[]>, hasRecords: (category: T) => Promise<boolean>): Promise<T[]> {
  const all = await categories;
  const shown = await Promise.all(all.map(hasRecords));
  return all.filter((_, index) => shown[index]);
}

async function HomeSections() {
  await connection();
  const now = new Date();
  const placeCategories = (kind: "facility" | "spot" | "workspace") =>
    categoriesWithRecords(listCategories(kind), async (c) => (await searchPlaces(kind, parsePlaceQuery({ category: c.slug }), 1)).total > 0);
  const [weekend, weekendKids, latest, facilities, spots, cities, eventCategories, facilityCategories, spotCategories, workspaceCategories] = await Promise.all([
    searchEvents(parseEventQuery({ date: "weekend" }), now, SECTION_SIZE),
    searchEvents(parseEventQuery({ date: "weekend", category: "kids" }), now, 1),
    searchEvents(parseEventQuery({ sort: "new" }), now, SECTION_SIZE),
    searchPlaces("facility", parsePlaceQuery({ sort: "new" }), SECTION_SIZE),
    searchPlaces("spot", parsePlaceQuery({}), SECTION_SIZE),
    listCities(),
    categoriesWithRecords(listCategories("event"), async (c) => (await searchEvents(parseEventQuery({ category: c.slug }), now, 1)).total > 0),
    placeCategories("facility"),
    placeCategories("spot"),
    placeCategories("workspace"),
  ]);
  const nowIso = now.toISOString();
  return (
    <>
      <section className="app__section">
        <div className="app__section-head">
          <h2>今週末のイベント</h2>
          <Link href="/events?date=weekend">すべて見る</Link>
        </div>
        {weekend.items.length === 0 ? (
          <p className="app__empty">
            今週末のイベントはまだありません。<Link href="/events">これからのイベント</Link>から探せます。
          </p>
        ) : (
          <div className="app__event-grid">
            {weekend.items.map((row) => (
              <EventCard key={row.public_id} event={toEventSummary(row)} now={nowIso} layout="compact" />
            ))}
          </div>
        )}
      </section>
      <section className="app__section">
        <div className="app__section-head">
          <h2>新着のイベント</h2>
          <Link href="/events?sort=new">すべて見る</Link>
        </div>
        {latest.items.length === 0 ? (
          <p className="app__empty">
            イベントはまだありません。<Link href="/facilities">公共施設</Link>から探せます。
          </p>
        ) : (
          <div className="app__event-grid">
            {latest.items.map((row) => (
              <EventCard key={row.public_id} event={toEventSummary(row)} now={nowIso} layout="compact" />
            ))}
          </div>
        )}
      </section>
      <section className="app__section">
        <div className="app__section-head">
          <h2>公共施設</h2>
          <Link href="/facilities">すべて見る</Link>
        </div>
        <div className="app__event-grid">
          {facilities.items.map((row) => (
            <PlaceCard key={row.public_id} place={toPlaceSummary(row, "facility")} layout="compact" />
          ))}
        </div>
      </section>
      <section className="app__section">
        <div className="app__section-head">
          <h2>公園・スポット</h2>
          <Link href="/spots">すべて見る</Link>
        </div>
        <div className="app__event-grid">
          {spots.items.map((row) => (
            <PlaceCard key={row.public_id} place={toPlaceSummary(row, "spot")} layout="compact" />
          ))}
        </div>
      </section>
      <section className="app__section">
        <div className="app__section-head">
          <h2>種類から探す</h2>
        </div>
        <ul className="app__links">
          {weekendKids.total > 0 && (
            <li>
              <Link href="/events?date=weekend&category=kids">今週末の子供向けイベント</Link>
            </li>
          )}
          {eventCategories.map((c) => (
            <li key={`event-${c.slug}`}>
              <Link href={`/events?category=${c.slug}`}>イベント：{c.name}</Link>
            </li>
          ))}
          {facilityCategories.map((c) => (
            <li key={`facility-${c.slug}`}>
              <Link href={`/facilities?category=${c.slug}`}>施設：{c.name}</Link>
            </li>
          ))}
          {spotCategories.map((c) => (
            <li key={`spot-${c.slug}`}>
              <Link href={`/spots?category=${c.slug}`}>スポット：{c.name}</Link>
            </li>
          ))}
          {workspaceCategories.map((c) => (
            <li key={`workspace-${c.slug}`}>
              <Link href={`/workspaces?category=${c.slug}`}>作業場所：{c.name}</Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="app__section">
        <div className="app__section-head">
          <h2>地域から探す</h2>
          <Link href="/areas">すべての地域</Link>
        </div>
        <ul className="app__links">
          {cities.map((c) => (
            <li key={c.slug}>
              <Link href={`/areas/${c.slug}`}>{c.name}</Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
