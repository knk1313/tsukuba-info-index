import Link from "next/link";
import { EventCard, PlaceCard, ShortcutLinks } from "@/components";
import { CardGrid } from "@/area/CardGrid";
import { EmptyState } from "@/area/EmptyState";
import { LinkGroups } from "@/area/LinkGroups";
import { LinkList } from "@/area/LinkList";
import { PageSection } from "@/area/Sections";
import { CALENDAR_PATH, type CalendarDay } from "@/lib/calendar";
import { WEEKEND_HREF, WEEKEND_KIDS_HREF, categoryLinkGroups, homeShortcuts, type HomeCategories } from "@/lib/home";
import { pickShortcuts, spareShortcuts } from "@/lib/home-shortcuts";
import { withIcons } from "./shortcut-icons";
import { resolveDatePreset } from "@/lib/search/dates";
import { SEASONS_PATH, SEASON_GUIDES, promotedGuides, seasonPath, type SeasonGuide } from "@/lib/seasons";
import { toEventSummary, toPlaceSummary, type EventRow, type PlaceCardRow } from "@/lib/search/mappers";
import { daysLabel } from "@/lib/seo/metadata";
import type { Weekend } from "@/lib/weekend";
import { DayStrip, LONG_HEADING } from "./Calendar";
import { CityTiles, type CityWithCounts } from "./CityTiles";
import { WeekendTimetable } from "./WeekendTimetable";

interface EventList {
  items: EventRow[];
}

export interface HomeData {
  days: readonly CalendarDay[];
  weekend: Weekend | null;
  latest: EventList;
  facilities: PlaceCardRow[];
  spots: PlaceCardRow[];
  cities: readonly CityWithCounts[];
  categories: HomeCategories;
}

const SEASON_INDEX_LINK = { label: "季節の催し", href: SEASONS_PATH };
const seasonLink = (guide: SeasonGuide) => ({ label: guide.linkLabel, href: seasonPath(guide) });

function EventGrid({ events, now }: { events: EventRow[]; now: Date }) {
  return (
    <CardGrid>
      {events.map((row) => (
        <EventCard key={row.public_id} event={toEventSummary(row)} now={now.toISOString()} layout="compact" />
      ))}
    </CardGrid>
  );
}

function PlaceGrid({ places, kind }: { places: PlaceCardRow[]; kind: "facility" | "spot" }) {
  return (
    <CardGrid>
      {places.map((row) => (
        <PlaceCard key={row.public_id} place={toPlaceSummary(row, kind)} layout="compact" />
      ))}
    </CardGrid>
  );
}

export function HomeContent({ data, now }: { data: HomeData; now: Date }) {
  const { days: nextDays, weekend, latest, facilities, spots, cities, categories } = data;
  const days = daysLabel(resolveDatePreset("weekend", now));
  const all = (href: string) => ({ label: "すべて見る", href });
  const kidsLink = { label: "子供向け", href: WEEKEND_KIDS_HREF };
  const shortcuts = homeShortcuts({
    weekend: weekend?.total ?? 0,
    weekendKids: weekend?.kids ?? 0,
    facilities: categories.facility,
    spots: categories.spot,
    season: [SEASON_INDEX_LINK, ...promotedGuides(now).map(seasonLink)],
  });
  return (
    <>
      <ShortcutLinks label="目的から探す" links={withIcons(pickShortcuts([...shortcuts, ...spareShortcuts({ events: categories.event.length, cities: cities.length })]))} />
      {nextDays.some((day) => day.entries.length > 0) && (
        <PageSection heading="2週間のイベント" links={[{ label: "カレンダー", href: CALENDAR_PATH }]}>
          <DayStrip days={nextDays} />
        </PageSection>
      )}
      {weekend && (
        <PageSection heading={`今週末のイベント ${days}`} links={[...(weekend.kids > 0 ? [kidsLink] : []), all(WEEKEND_HREF)]}>
          {weekend.days.every(({ timed, others }) => timed.length + others.length === 0) ? (
            <EmptyState>
              {weekend.total > 0 ? (
                <Link href={WEEKEND_HREF}>{LONG_HEADING}</Link>
              ) : (
                <>
                  {weekend.days.some(({ today }) => today) ? "このあとのイベントはありません。" : "今週末のイベントはまだありません。"}
                  <Link href="/events">これからのイベント</Link>
                </>
              )}
            </EmptyState>
          ) : (
            <WeekendTimetable weekend={weekend} />
          )}
        </PageSection>
      )}
      <PageSection heading="公共施設" links={[all("/facilities")]}>
        <PlaceGrid places={facilities} kind="facility" />
      </PageSection>
      <PageSection heading="公園・スポット" links={[all("/spots")]}>
        <PlaceGrid places={spots} kind="spot" />
      </PageSection>
      <PageSection heading="新着のイベント" links={[all("/events?sort=new")]}>
        {latest.items.length === 0 ? (
          <EmptyState>イベントはまだありません。</EmptyState>
        ) : (
          <EventGrid events={latest.items} now={now} />
        )}
      </PageSection>
      <PageSection heading="種類から探す">
        <LinkGroups
          groups={[...categoryLinkGroups(categories), { label: "季節", links: [SEASON_INDEX_LINK, ...SEASON_GUIDES.map(seasonLink)] }].map((group) => ({ key: group.label, heading: group.label, list: <LinkList links={group.links} /> }))}
        />
      </PageSection>
      <PageSection heading="地域から探す" links={[{ label: "すべての地域", href: "/areas" }]}>
        <CityTiles cities={cities} />
      </PageSection>
    </>
  );
}
