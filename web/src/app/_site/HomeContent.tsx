import Link from "next/link";
import type { ReactNode } from "react";
import { EventCard, PlaceCard, ShortcutLinks } from "@/components";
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

interface SectionLink {
  label: string;
  href: string;
}

function Section({ heading, more = [], children }: { heading: string; more?: SectionLink | readonly SectionLink[]; children: ReactNode }) {
  return (
    <section className="app__section">
      <div className="app__section-head">
        <h2>{heading}</h2>
        {[more].flat().map((link) => (
          <Link key={link.href} href={link.href}>
            {link.label}
          </Link>
        ))}
      </div>
      {children}
    </section>
  );
}

function EventGrid({ events, now }: { events: EventRow[]; now: Date }) {
  return (
    <div className="app__event-grid">
      {events.map((row) => (
        <EventCard key={row.public_id} event={toEventSummary(row)} now={now.toISOString()} layout="compact" />
      ))}
    </div>
  );
}

function PlaceGrid({ places, kind }: { places: PlaceCardRow[]; kind: "facility" | "spot" }) {
  return (
    <div className="app__event-grid">
      {places.map((row) => (
        <PlaceCard key={row.public_id} place={toPlaceSummary(row, kind)} layout="compact" />
      ))}
    </div>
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
        <Section heading="2週間のイベント" more={{ label: "カレンダー", href: CALENDAR_PATH }}>
          <DayStrip days={nextDays} />
        </Section>
      )}
      {weekend && (
        <Section heading={`今週末のイベント ${days}`} more={[...(weekend.kids > 0 ? [kidsLink] : []), all(WEEKEND_HREF)]}>
          {weekend.days.every(({ timed, others }) => timed.length + others.length === 0) ? (
            <p className="app__empty">
              {weekend.total > 0 ? (
                <Link href={WEEKEND_HREF}>{LONG_HEADING}</Link>
              ) : (
                <>
                  {weekend.days.some(({ today }) => today) ? "このあとのイベントはありません。" : "今週末のイベントはまだありません。"}
                  <Link href="/events">これからのイベント</Link>
                </>
              )}
            </p>
          ) : (
            <WeekendTimetable weekend={weekend} />
          )}
        </Section>
      )}
      <Section heading="公共施設" more={all("/facilities")}>
        <PlaceGrid places={facilities} kind="facility" />
      </Section>
      <Section heading="公園・スポット" more={all("/spots")}>
        <PlaceGrid places={spots} kind="spot" />
      </Section>
      <Section heading="新着のイベント" more={all("/events?sort=new")}>
        {latest.items.length === 0 ? (
          <p className="app__empty">イベントはまだありません。</p>
        ) : (
          <EventGrid events={latest.items} now={now} />
        )}
      </Section>
      <Section heading="種類から探す">
        <div className="app__link-groups">
          {[...categoryLinkGroups(categories), { label: "季節", links: [SEASON_INDEX_LINK, ...SEASON_GUIDES.map(seasonLink)] }].map((group) => (
            <div key={group.label}>
              <h3 className="app__link-heading">{group.label}</h3>
              <ul className="app__links">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>
      <Section heading="地域から探す" more={{ label: "すべての地域", href: "/areas" }}>
        <CityTiles cities={cities} />
      </Section>
    </>
  );
}
