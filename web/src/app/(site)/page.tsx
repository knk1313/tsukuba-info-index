import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EventCard, PlaceCard } from "@/components";
import { SiteSearch } from "../_site/SiteSearch";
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
      <section className="app__hero">
        <h1 className="app__page-title">つくば周辺の、イベントと施設を探す</h1>
        <p>つくば市と周辺の市町村のイベントと公共施設を、出典と最終確認日時つきでまとめています。</p>
        <SiteSearch size="md" />
      </section>
      <Suspense fallback={<p className="app__empty">読み込んでいます</p>}>
        <HomeSections />
      </Suspense>
    </main>
  );
}

async function HomeSections() {
  await connection();
  const now = new Date();
  const [weekend, latest, facilities, spots, cities, eventCategories, facilityCategories] = await Promise.all([
    searchEvents(parseEventQuery({ date: "weekend" }), now, SECTION_SIZE),
    searchEvents(parseEventQuery({ sort: "new" }), now, SECTION_SIZE),
    searchPlaces("facility", parsePlaceQuery({ sort: "new" }), SECTION_SIZE),
    searchPlaces("spot", parsePlaceQuery({}), SECTION_SIZE),
    listCities(),
    listCategories("event"),
    listCategories("facility"),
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
          <p className="app__empty">今週末に開かれるイベントは、まだ掲載していません。</p>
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
          <p className="app__empty">掲載しているイベントはまだありません。</p>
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
        </ul>
      </section>
      <section className="app__section">
        <div className="app__section-head">
          <h2>市町村から探す</h2>
        </div>
        <ul className="app__links">
          {cities.map((c) => (
            <li key={c.slug}>
              <Link href={`/events?city=${c.slug}`}>{c.name}のイベント</Link>
              {" / "}
              <Link href={`/facilities?city=${c.slug}`}>施設</Link>
              {" / "}
              <Link href={`/spots?city=${c.slug}`}>公園・スポット</Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
