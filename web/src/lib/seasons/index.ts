import { formatDate } from "@/components/format";
import { tokyoToday } from "../search/dates";
import type { EventRow } from "../search/mappers";
import { SEASON_CITIES } from "./cities";
import type { Festival, SeasonGuide, SeasonPeriod, SeasonSource, SeasonSpot } from "./types";
import { SAKURA } from "./sakura";
import { UME } from "./ume";

export type * from "./types";

export const SEASON_GUIDES: readonly SeasonGuide[] = [UME, SAKURA];

export const SEASONS_PATH = "/seasons";

export function seasonPath(guide: Pick<SeasonGuide, "slug">, city?: string): string {
  return `${SEASONS_PATH}/${guide.slug}${city ? `#${city}` : ""}`;
}

function comingPeriod(festival: Festival, now: Date): SeasonPeriod | null {
  return festival.next && festival.next.endsOn >= tokyoToday(now) ? festival.next : null;
}

export const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

function dayText(date: string, withYear: boolean): string {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${withYear ? `${year}年` : ""}${month}月${day}日(${weekday})`;
}

function periodText({ startsOn, endsOn }: SeasonPeriod): string {
  if (startsOn === endsOn) return dayText(startsOn, true);
  return `${dayText(startsOn, true)}〜${dayText(endsOn, startsOn.slice(0, 4) !== endsOn.slice(0, 4))}`;
}

function yearPeriodText(period: SeasonPeriod): string {
  return periodText(period).replace("年", "年は");
}

export interface FestivalSchedule {
  announced: boolean;
  text: string;
}

export function festivalSchedule(festival: Festival, checkedAt: string, now: Date): FestivalSchedule {
  const coming = comingPeriod(festival, now);
  if (coming) return { announced: true, text: periodText(coming) };
  const previous = festival.next ?? festival.last;
  const status = festival.next ? "次の日程はまだ載せていません" : `次の日程は未発表です（${formatDate(checkedAt)}時点）`;
  return { announced: false, text: `${status}。${yearPeriodText(previous)}でした` };
}

function headed(texts: { withFestival: string | null; plain: string }, guide: SeasonGuide, now: Date): string {
  const main = guide.festivals[0];
  return texts.withFestival && main && comingPeriod(main, now) ? texts.withFestival : texts.plain;
}

export function seasonHeading(guide: SeasonGuide, now: Date): string {
  return headed(guide.heading, guide, now);
}

export function seasonTitle(guide: SeasonGuide, now: Date): string {
  return headed(guide.title, guide, now);
}

export interface CitySpots {
  slug: string;
  name: string;
  spots: SeasonSpot[];
}

export function spotsByCity(guide: SeasonGuide): CitySpots[] {
  return SEASON_CITIES.map(({ slug, name }) => ({ slug, name, spots: guide.spots.filter((spot) => spot.city === slug) })).filter(
    (city) => city.spots.length > 0,
  );
}

export interface NightSpot {
  id: string;
  name: string;
  city: string;
  value: string;
}

const NIGHT = "夜桜";

export function nightSpots(guide: SeasonGuide): NightSpot[] {
  return spotsByCity(guide).flatMap((city) =>
    city.spots.flatMap(({ id, name, facts }) =>
      facts.filter((fact) => fact.term === NIGHT).map(({ value }) => ({ id, name, city: city.name, value })),
    ),
  );
}

export function seasonSources(guide: SeasonGuide): SeasonSource[] {
  const all = [
    ...guide.festivals.map((festival) => festival.official),
    ...guide.tables.map((table) => table.source),
    ...guide.spots.flatMap((spot) => [spot.official, ...spot.sources]),
  ];
  return [...new Map(all.map((source) => [source.url ?? source.name, source])).values()];
}

function within({ from, to }: { from: string; to: string }, now: Date): boolean {
  const monthDay = tokyoToday(now).slice(5);
  return from <= monthDay && monthDay <= to;
}

export function promotedGuides(now: Date, guides: readonly SeasonGuide[] = SEASON_GUIDES): SeasonGuide[] {
  return guides.filter(({ promoted }) => within(promoted, now));
}

export function bloomingGuides(now: Date, guides: readonly SeasonGuide[] = SEASON_GUIDES): SeasonGuide[] {
  return guides.filter(({ blooms }) => within(blooms, now));
}

export function regionSeasonLinks(slug: string, guides: readonly SeasonGuide[] = SEASON_GUIDES): { label: string; href: string }[] {
  return guides.flatMap((guide) => {
    const city = spotsByCity(guide).find((c) => c.slug === slug);
    return city ? [{ label: `${city.name}の${guide.linkLabel}（${city.spots.length}か所）`, href: seasonPath(guide, slug) }] : [];
  });
}

const startKey = (row: EventRow) => `${row.next_starts_on} ${row.next_start_time ?? ""}`;

export async function loadSeasonEvents(
  guide: Pick<SeasonGuide, "eventWords">,
  search: (word: string) => Promise<{ items: EventRow[] }>,
): Promise<EventRow[]> {
  const found = await Promise.all(
    guide.eventWords.map((word) =>
      search(word).then(
        ({ items }) => items,
        (error: unknown) => {
          console.error("季節の催しを読めませんでした", word, error);
          return [];
        },
      ),
    ),
  );
  const named = found.flat().filter((row) => guide.eventWords.some((word) => row.name.includes(word)));
  return [...new Map(named.map((row) => [row.public_id, row])).values()].sort((a, b) => startKey(a).localeCompare(startKey(b)));
}
