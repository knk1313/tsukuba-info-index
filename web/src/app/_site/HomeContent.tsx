import Link from "next/link";
import type { ReactNode } from "react";
import { EventCard, PlaceCard, ShortcutLinks } from "@/components";
import { CALENDAR_PATH, type CalendarDay } from "@/lib/calendar";
import { WEEKEND_HREF, WEEKEND_KIDS_HREF, categoryLinkGroups, homeShortcuts, weekendPicks, type HomeCategories } from "@/lib/home";
import { resolveDatePreset } from "@/lib/search/dates";
import { SEASONS_PATH, SEASON_GUIDES, promotedGuides, seasonPath, type SeasonGuide } from "@/lib/seasons";
import { toEventSummary, toPlaceSummary, type EventRow, type PlaceRow } from "@/lib/search/mappers";
import type { Option } from "@/lib/search/repository";
import { daysLabel } from "@/lib/seo/metadata";
import { DayStrip } from "./Calendar";

interface EventList {
  items: EventRow[];
}

export interface HomeData {
  days: readonly CalendarDay[];
  weekend: EventList;
  weekendKids: EventList;
  latest: EventList;
  facilities: PlaceRow[];
  spots: PlaceRow[];
  cities: readonly Option[];
  categories: HomeCategories;
}

const SEASON_INDEX_LINK = { label: "季節の催しと花", href: SEASONS_PATH };
const seasonLink = (guide: SeasonGuide) => ({ label: guide.linkLabel, href: seasonPath(guide) });

function Section({ heading, more, children }: { heading: string; more?: { label: string; href: string }; children: ReactNode }) {
  return (
    <section className="app__section">
      <div className="app__section-head">
        <h2>{heading}</h2>
        {more && <Link href={more.href}>{more.label}</Link>}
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

function PlaceGrid({ places, kind }: { places: PlaceRow[]; kind: "facility" | "spot" }) {
  return (
    <div className="app__event-grid">
      {places.map((row) => (
        <PlaceCard key={row.public_id} place={toPlaceSummary(row, kind)} layout="compact" />
      ))}
    </div>
  );
}

export function HomeContent({ data, now }: { data: HomeData; now: Date }) {
  const { days: nextDays, weekend, weekendKids, latest, facilities, spots, cities, categories } = data;
  const days = daysLabel(resolveDatePreset("weekend", now));
  const all = (href: string) => ({ label: "すべて見る", href });
  const weekendEvents = weekendPicks(weekend.items, now);
  const weekendKidsEvents = weekendPicks(weekendKids.items, now);
  const shortcuts = homeShortcuts({
    weekend: weekendEvents.length,
    weekendKids: weekendKidsEvents.length,
    facilities: categories.facility,
    spots: categories.spot,
    season: [SEASON_INDEX_LINK, ...promotedGuides(now).map(seasonLink)],
  });
  return (
    <>
      <ShortcutLinks label="目的から探す" links={shortcuts} />
      {nextDays.some((day) => day.entries.length > 0) && (
        <Section heading="2週間のイベント" more={{ label: "カレンダー", href: CALENDAR_PATH }}>
          <DayStrip days={nextDays} />
        </Section>
      )}
      <Section heading={`今週末のイベント ${days}`} more={all(WEEKEND_HREF)}>
        {weekendEvents.length === 0 ? (
          <p className="app__empty">
            今週末のイベントはまだありません。<Link href="/events">これからのイベント</Link>から探せます。
          </p>
        ) : (
          <EventGrid events={weekendEvents} now={now} />
        )}
      </Section>
      {weekendKidsEvents.length > 0 && (
        <Section heading={`今週末の子供向けイベント ${days}`} more={all(WEEKEND_KIDS_HREF)}>
          <EventGrid events={weekendKidsEvents} now={now} />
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
          <p className="app__empty">
            イベントはまだありません。<Link href="/facilities">公共施設</Link>から探せます。
          </p>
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
        <ul className="app__links">
          {cities.map((c) => (
            <li key={c.slug}>
              <Link href={`/areas/${c.slug}`}>{c.name}</Link>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
