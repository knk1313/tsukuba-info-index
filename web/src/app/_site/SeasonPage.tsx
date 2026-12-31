import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import { DataTable, EntityHeader, EventCard, ExternalIcon, ShortcutLinks, SourceAttribution } from "@/components";
import { BloomBand } from "./BloomBand";
import { MapLink } from "./MapLink";
import { NextStep } from "./NextStep";
import { SeasonMapSection } from "./SeasonMapSection";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG } from "@/lib/search/cache";
import { toEventSummary, type EventRow } from "@/lib/search/mappers";
import { parseEventQuery } from "@/lib/search/params";
import { searchEvents } from "@/lib/search/repository";
import {
  SEASONS_PATH,
  SEASON_GUIDES,
  festivalSchedule,
  loadSeasonEvents,
  nightSpots,
  seasonHeading,
  seasonPath,
  seasonSources,
  seasonTitle,
  spotsByCity,
  type BloomReport,
  type BloomTable,
  type Festival,
  type NightSpot,
  type SeasonGuide,
  type SeasonLink,
  type SeasonSpot,
} from "@/lib/seasons";
import { loadBloomReports } from "@/lib/seasons/bloom-store";
import { bloomBand } from "@/lib/seasons/thirds";
import { breadcrumbJsonLd, serializeJsonLd, webPageJsonLd } from "@/lib/seo/jsonld";
import { regionMetadata } from "@/lib/seo/metadata";
import { SeasonFacts } from "./SeasonFacts";

function guideFor(slug: string): SeasonGuide {
  const guide = SEASON_GUIDES.find((g) => g.slug === slug);
  if (!guide) throw new Error(`季節のページがありません：${slug}`);
  return guide;
}

export async function seasonMetadata(slug: string): Promise<Metadata> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  const guide = guideFor(slug);
  return regionMetadata(seasonPath(guide), seasonTitle(guide, new Date()), guide.description, true);
}

export async function SeasonPage({ slug }: { slug: string }) {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  const guide = guideFor(slug);
  const now = new Date();
  const [events, reports] = await Promise.all([
    loadSeasonEvents(guide, (q) => searchEvents(parseEventQuery({ q }), now)),
    loadBloomReports(guide, now),
  ]);
  return (
    <main className="app__main app__article">
      <SeasonContent guide={guide} events={events} reports={reports} now={now} />
    </main>
  );
}

function OfficialLink({ to }: { to: SeasonLink }) {
  return (
    <a href={to.url} target="_blank" rel="noopener" data-outbound="official">
      <span className="app__guide-text">
        {to.name.slice(0, -1)}
        <span className="app__guide-end">
          {to.name.slice(-1)}
          <ExternalIcon size={13} />
        </span>
      </span>
      <span className="bu-entity__sr">（新しいタブで開きます）</span>
    </a>
  );
}

function FestivalBlock({ festival, checkedAt, now }: { festival: Festival; checkedAt: string; now: Date }) {
  const schedule = festivalSchedule(festival, checkedAt, now);
  return (
    <article className="app__guide-item">
      <h3>{festival.name}</h3>
      <SeasonFacts
        facts={[{ term: "日程", value: schedule.text }, { term: "場所", value: festival.place }, ...(schedule.announced ? festival.facts : [])]}
      />
      {schedule.announced ? (
        <NextStep step={{ href: festival.official.url, label: "公式の案内を見る", outbound: "official" }} />
      ) : (
        <p className="app__guide-links">
          <OfficialLink to={festival.official} />
        </p>
      )}
    </article>
  );
}

function SpotBlock({ spot, city }: { spot: SeasonSpot; city: string }) {
  return (
    <article className="app__guide-item" id={spot.id}>
      <h3>{spot.name}</h3>
      {spot.lead && <p>{spot.lead}</p>}
      <SeasonFacts facts={spot.address ? [...spot.facts, { term: "住所", value: spot.address }] : spot.facts} />
      <div className="app__guide-links">
        <OfficialLink to={spot.official} />
        <MapLink name={spot.name} address={spot.address} city={city} named />
        {spot.detail && <Link href={spot.detail}>{spot.name}の設備と周辺の情報</Link>}
      </div>
    </article>
  );
}

function BloomSection({ table, now }: { table: BloomTable; now: Date }) {
  const band = bloomBand(table.rows, now);
  return (
    <section className="app__detail">
      <h2>{table.heading}</h2>
      {band ? (
        <BloomBand band={band} />
      ) : (
        <DataTable
          caption={table.heading}
          layout="table"
          rows={table.rows}
          rowKey={(row) => `${row.label}-${row.when}`}
          columns={[
            { key: "label", header: table.columns.label, cell: (row) => row.label },
            { key: "when", header: table.columns.when, cell: (row) => row.when },
            { key: "where", header: table.columns.where, cell: (row) => row.where },
          ]}
        />
      )}
      <p className="app__guide-note">{table.note}</p>
    </section>
  );
}

function NightSection({ spots, flower }: { spots: readonly NightSpot[]; flower: string }) {
  if (spots.length === 0) return null;
  const heading = `夜に${flower}を見られる場所`;
  return (
    <section className="app__detail">
      <h2>{heading}</h2>
      <DataTable
        caption={heading}
        layout="table"
        rows={spots}
        rowKey={(spot) => spot.id}
        columns={[
          { key: "name", header: "場所", cell: (spot) => <a className="app__guide-jump" href={`#${spot.id}`}>{spot.name}</a> },
          { key: "value", header: "点灯", cell: (spot) => spot.value },
        ]}
      />
      <p className="app__guide-note">点灯の日時は年によって変わります。</p>
    </section>
  );
}

export function SeasonContent({
  guide,
  events,
  reports = [],
  now,
}: {
  guide: SeasonGuide;
  events: readonly EventRow[];
  reports?: readonly BloomReport[];
  now: Date;
}) {
  const path = seasonPath(guide);
  const heading = seasonHeading(guide, now);
  const cities = spotsByCity(guide);
  const sources = seasonSources(guide);
  const breadcrumbs = [{ label: "ホーム", href: "/" }, { label: "季節", href: SEASONS_PATH }, { label: guide.linkLabel }];
  const structured = [
    breadcrumbJsonLd(breadcrumbs, path),
    webPageJsonLd({ path, name: heading, description: guide.description, lastVerifiedAt: guide.checkedAt, sources }),
  ];
  const festivalLeads = heading === guide.heading.withFestival;
  const map = <SeasonMapSection guide={guide} reports={reports} now={now} />;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(structured) }} />
      <EntityHeader breadcrumbs={breadcrumbs} title={heading} />
      <ShortcutLinks label="市町村から探す" links={cities.map((c) => ({ label: `${c.name} ${c.spots.length}か所`, href: `#${c.slug}` }))} />
      {!festivalLeads && map}
      {guide.tables.filter((table) => table.first).map((table) => (
        <BloomSection key={table.heading} table={table} now={now} />
      ))}
      {guide.festivals.length > 0 && (
        <section className="app__detail">
          <h2>{guide.flower}の祭りの日程</h2>
          {guide.festivals.map((festival) => (
            <FestivalBlock key={festival.name} festival={festival} checkedAt={guide.checkedAt} now={now} />
          ))}
        </section>
      )}
      {festivalLeads && map}
      {events.length > 0 && (
        <section className="app__detail">
          <h2>これからの{guide.flower}のイベント</h2>
          <div className="app__event-grid">
            {events.map((row) => (
              <EventCard key={row.public_id} event={toEventSummary(row)} now={now.toISOString()} layout="compact" headingLevel={3} />
            ))}
          </div>
        </section>
      )}
      <NightSection spots={nightSpots(guide)} flower={guide.flower} />
      {cities.map((c) => (
        <section key={c.slug} id={c.slug} className="app__detail">
          <h2>
            {c.name}の{guide.linkLabel}
          </h2>
          {c.spots.map((spot) => (
            <SpotBlock key={spot.id} spot={spot} city={c.name} />
          ))}
        </section>
      ))}
      {guide.tables.filter((table) => !table.first).map((table) => (
        <BloomSection key={table.heading} table={table} now={now} />
      ))}
      <SourceAttribution sources={sources} checkedAt={guide.checkedAt} now={now.toISOString()} />
    </>
  );
}
