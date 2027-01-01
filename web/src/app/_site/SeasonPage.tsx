import { GuideLinks, GuideNote, JumpLink } from "@/area/PageText";
import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DataTable, EntityHeader, EventCard, ShortcutLinks, SourceAttribution } from "@/components";
import { BloomBand } from "@/area/BloomBand";
import { CardGrid } from "@/area/CardGrid";
import { EmptyState } from "@/area/EmptyState";
import { FactTable } from "@/area/FactTable";
import { GuideItem, OfficialLink } from "@/area/GuideItem";
import { DetailSection } from "@/area/Sections";
import { GoToHash } from "./GoToHash";
import { MapLink } from "./MapLink";
import { NextStep } from "./NextStep";
import { SeasonMapSection } from "./SeasonMapSection";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG } from "@/lib/search/cache";
import { tokyoToday } from "@/lib/search/dates";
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
  type SeasonSpot,
} from "@/lib/seasons";
import { loadBloomReports } from "@/lib/seasons/bloom-store";
import { bloomBand } from "@/lib/seasons/thirds";
import { breadcrumbJsonLd, serializeJsonLd, webPageJsonLd } from "@/lib/seo/jsonld";
import { regionMetadata } from "@/lib/seo/metadata";

function guideFor(slug: string): SeasonGuide {
  const guide = SEASON_GUIDES.find((g) => g.slug === slug);
  if (!guide) throw new Error(`季節のページがありません：${slug}`);
  return guide;
}

export async function seasonMetadata(slug: string): Promise<Metadata> {
  await connection();
  const guide = guideFor(slug);
  return regionMetadata(seasonPath(guide), seasonTitle(guide, new Date()), guide.description, true);
}

export function SeasonPage({ slug }: { slug: string }) {
  return (
    <main className="app__main app__article">
      <Suspense fallback={<EmptyState>名所を読み込んでいます</EmptyState>}>
        <SeasonToday slug={slug} />
      </Suspense>
    </main>
  );
}

async function SeasonToday({ slug }: { slug: string }) {
  await connection();
  return <SeasonOfDay slug={slug} day={tokyoToday(new Date())} />;
}

async function SeasonOfDay({ slug }: { slug: string; day: string }) {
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
    <>
      <SeasonContent guide={guide} events={events} reports={reports} now={now} />
      <GoToHash />
    </>
  );
}

function FestivalBlock({ festival, checkedAt, now }: { festival: Festival; checkedAt: string; now: Date }) {
  const schedule = festivalSchedule(festival, checkedAt, now);
  return (
    <GuideItem title={festival.name}>
      <FactTable
        hideEmpty
        facts={[{ term: "日程", value: schedule.text }, { term: "場所", value: festival.place }, ...(schedule.announced ? festival.facts : [])]}
      />
      {schedule.announced ? (
        <NextStep step={{ href: festival.official.url, label: "公式の案内を見る", outbound: "official" }} />
      ) : (
        <GuideLinks as="p">
          <OfficialLink to={festival.official} />
        </GuideLinks>
      )}
    </GuideItem>
  );
}

function SpotBlock({ spot, city }: { spot: SeasonSpot; city: string }) {
  return (
    <GuideItem id={spot.id} title={spot.name}>
      {spot.lead && <p>{spot.lead}</p>}
      <FactTable hideEmpty facts={spot.address ? [...spot.facts, { term: "住所", value: spot.address }] : spot.facts} />
      <GuideLinks>
        <OfficialLink to={spot.official} />
        <MapLink name={spot.name} address={spot.address} city={city} named />
        {spot.detail && <Link href={spot.detail}>{spot.name}の設備と周辺の情報</Link>}
      </GuideLinks>
    </GuideItem>
  );
}

function BloomSection({ table, now }: { table: BloomTable; now: Date }) {
  const band = bloomBand(table.rows, now);
  return (
    <DetailSection heading={table.heading}>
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
      <GuideNote>{table.note}</GuideNote>
    </DetailSection>
  );
}

function NightSection({ spots, flower }: { spots: readonly NightSpot[]; flower: string }) {
  if (spots.length === 0) return null;
  const heading = `夜に${flower}を見られる場所`;
  return (
    <DetailSection heading={heading}>
      <DataTable
        caption={heading}
        layout="table"
        rows={spots}
        rowKey={(spot) => spot.id}
        columns={[
          { key: "name", header: "場所", cell: (spot) => <JumpLink href={`#${spot.id}`}>{spot.name}</JumpLink> },
          { key: "value", header: "点灯", cell: (spot) => spot.value },
        ]}
      />
      <GuideNote>点灯の日時は年によって変わります。</GuideNote>
    </DetailSection>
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
        <DetailSection heading={<>{guide.flower}の祭りの日程</>}>
          {guide.festivals.map((festival) => (
            <FestivalBlock key={festival.name} festival={festival} checkedAt={guide.checkedAt} now={now} />
          ))}
        </DetailSection>
      )}
      {festivalLeads && map}
      {events.length > 0 && (
        <DetailSection heading={<>これからの{guide.flower}のイベント</>}>
          <CardGrid>
            {events.map((row) => (
              <EventCard key={row.public_id} event={toEventSummary(row)} now={now.toISOString()} layout="compact" headingLevel={3} />
            ))}
          </CardGrid>
        </DetailSection>
      )}
      <NightSection spots={nightSpots(guide)} flower={guide.flower} />
      {cities.map((c) => (
        <DetailSection
          key={c.slug}
          id={c.slug}
          heading={
            <>
              {c.name}の{guide.linkLabel}
            </>
          }
        >
          {c.spots.map((spot) => (
            <SpotBlock key={spot.id} spot={spot} city={c.name} />
          ))}
        </DetailSection>
      ))}
      {guide.tables.filter((table) => !table.first).map((table) => (
        <BloomSection key={table.heading} table={table} now={now} />
      ))}
      <SourceAttribution sources={sources} checkedAt={guide.checkedAt} now={now.toISOString()} />
    </>
  );
}
