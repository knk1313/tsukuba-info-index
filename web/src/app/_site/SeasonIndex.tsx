import { JumpLink } from "@/area/PageText";
import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { Suspense } from "react";
import { EntityHeader, ShortcutLinks } from "@/components";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG } from "@/lib/search/cache";
import { tokyoToday } from "@/lib/search/dates";
import { parseEventQuery } from "@/lib/search/params";
import { searchEvents } from "@/lib/search/repository";
import { SEASONS_PATH, SEASON_GUIDES, festivalSchedule, bloomingGuides, seasonPath, type SeasonFact, type SeasonGuide } from "@/lib/seasons";
import { loadSeasonThemes, type ShownTheme } from "@/lib/seasons/themes";
import { breadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { regionMetadata } from "@/lib/seo/metadata";
import { EmptyState } from "@/area/EmptyState";
import { FactTable } from "@/area/FactTable";
import { GuideItem } from "@/area/GuideItem";
import { SeasonMark } from "@/area/SeasonMark";
import { DetailSection } from "@/area/Sections";
import { EventDateRow, EventDateRows } from "./EventDateRows";
import { GoToHash } from "./GoToHash";
import { SeasonBand } from "./SeasonLook";
import { SeasonYear } from "./SeasonYear";

const HEADING = "つくば周辺の季節の催しと花の名所";
const DESCRIPTION =
  "初詣、ひなまつり、花火、紅葉、イルミネーションなど、一年の季節の催しのうち、つくば市と周辺の市町村でこれから開かれるものと、梅や桜の名所をまとめました。日時と場所を確かめて、公式の案内へ進めます。";
const EVENTS_PER_WORD = 100;

export function seasonIndexMetadata(): Metadata {
  return regionMetadata(SEASONS_PATH, HEADING, DESCRIPTION, true);
}

export function SeasonIndexPage() {
  return (
    <main className="app__main app__article">
      <Suspense fallback={<EmptyState>季節の催しを読み込んでいます</EmptyState>}>
        <SeasonIndexToday />
      </Suspense>
    </main>
  );
}

async function SeasonIndexToday() {
  await connection();
  return <SeasonIndexOfDay day={tokyoToday(new Date())} />;
}

async function SeasonIndexOfDay({}: { day: string }) {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  const now = new Date();
  const themes = await loadSeasonThemes((q) => searchEvents(parseEventQuery({ q }), now, EVENTS_PER_WORD), now);
  return (
    <>
      <SeasonIndexContent themes={themes} now={now} />
      <GoToHash />
    </>
  );
}

function flowerFacts(guide: SeasonGuide, now: Date): SeasonFact[] {
  const festivals = guide.festivals
    .map(({ name, ...festival }) => ({ name, ...festivalSchedule({ name, ...festival }, guide.checkedAt, now) }))
    .filter(({ announced }) => announced)
    .map(({ name, text }) => `${name} ${text}`);
  return [{ term: "咲く時期", value: guide.blooms.text }, ...(festivals.length > 0 ? [{ term: "祭り", value: festivals.join("\n") }] : [])];
}

function FlowerSection({ now }: { now: Date }) {
  return (
    <DetailSection id="flowers" mark={<SeasonMark slug="flowers" />} heading="花の名所">
      {SEASON_GUIDES.map((guide) => (
        <GuideItem
          key={guide.slug}
          title={
            <JumpLink href={seasonPath(guide)}>
              {guide.linkLabel}（{guide.spots.length}か所）
            </JumpLink>
          }
        >
          <FactTable hideEmpty facts={flowerFacts(guide, now)} />
        </GuideItem>
      ))}
    </DetailSection>
  );
}

export function SeasonIndexContent({ themes, now }: { themes: readonly ShownTheme[]; now: Date }) {
  const breadcrumbs = [{ label: "ホーム", href: "/" }, { label: "季節" }];
  const flowersFirst = bloomingGuides(now).length > 0;
  const eventLinks = themes.map(({ theme, events }) => ({ label: `${theme.name} ${events.length}件`, href: `#${theme.slug}` }));
  const flowerLinks = SEASON_GUIDES.map((guide) => ({ label: `${guide.linkLabel} ${guide.spots.length}か所`, href: seasonPath(guide) }));
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd(breadcrumbs, SEASONS_PATH)) }} />
      <SeasonBand now={now} />
      <EntityHeader breadcrumbs={breadcrumbs} title={HEADING} />
      <ShortcutLinks label="季節のものから探す" links={flowersFirst ? [...flowerLinks, ...eventLinks] : [...eventLinks, ...flowerLinks]} />
      <SeasonYear now={now} shown={themes.map(({ theme }) => theme.slug)} />
      {flowersFirst && <FlowerSection now={now} />}
      {themes.map(({ theme, events }) => (
        <DetailSection key={theme.slug} id={theme.slug} mark={<SeasonMark slug={theme.slug} />} heading={theme.name}>
          <EventDateRows>
            {events.map((row) => (
              <EventDateRow key={row.public_id} row={row} now={now} />
            ))}
          </EventDateRows>
        </DetailSection>
      ))}
      {!flowersFirst && <FlowerSection now={now} />}
    </>
  );
}
