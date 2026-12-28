import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import { EntityHeader, EventCard, ShortcutLinks } from "@/components";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG } from "@/lib/search/cache";
import { toEventSummary } from "@/lib/search/mappers";
import { parseEventQuery } from "@/lib/search/params";
import { searchEvents } from "@/lib/search/repository";
import { SEASONS_PATH, SEASON_GUIDES, festivalSchedule, bloomingGuides, seasonPath, type SeasonFact, type SeasonGuide } from "@/lib/seasons";
import { loadSeasonThemes, type ShownTheme } from "@/lib/seasons/themes";
import { breadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { regionMetadata } from "@/lib/seo/metadata";
import { SeasonFacts } from "./SeasonFacts";
import { SeasonBand } from "./SeasonLook";
import { SeasonMark } from "./SeasonMark";
import { SeasonYear } from "./SeasonYear";

const HEADING = "つくば周辺の季節の催しと花の名所";
const DESCRIPTION =
  "初詣、ひなまつり、花火、紅葉、イルミネーションなど、一年の季節の催しのうち、つくば市と周辺の市町村でこれから開かれるものと、梅や桜の名所をまとめました。日時と場所を確かめて、公式の案内へ進めます。";
const EVENTS_PER_WORD = 100;

export function seasonIndexMetadata(): Metadata {
  return regionMetadata(SEASONS_PATH, HEADING, DESCRIPTION, true);
}

export async function SeasonIndexPage() {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  const now = new Date();
  const themes = await loadSeasonThemes((q) => searchEvents(parseEventQuery({ q }), now, EVENTS_PER_WORD), now);
  return (
    <main className="app__main app__article">
      <SeasonIndexContent themes={themes} now={now} />
    </main>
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
    <section id="flowers" className="app__detail">
      <div className="app__season-head">
        <SeasonMark slug="flowers" />
        <h2>花の名所</h2>
      </div>
      {SEASON_GUIDES.map((guide) => (
        <article key={guide.slug} className="app__guide-item">
          <h3>
            <Link className="app__guide-jump" href={seasonPath(guide)}>
              {guide.linkLabel}（{guide.spots.length}か所）
            </Link>
          </h3>
          <SeasonFacts facts={flowerFacts(guide, now)} />
        </article>
      ))}
    </section>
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
        <section key={theme.slug} id={theme.slug} className="app__detail">
          <div className="app__season-head">
            <SeasonMark slug={theme.slug} />
            <h2>{theme.name}</h2>
          </div>
          <div className="app__event-grid">
            {events.map((row) => (
              <EventCard key={row.public_id} event={toEventSummary(row)} now={now.toISOString()} layout="compact" headingLevel={3} />
            ))}
          </div>
        </section>
      ))}
      {!flowersFirst && <FlowerSection now={now} />}
    </>
  );
}
