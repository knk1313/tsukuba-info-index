import type { ShortcutLink } from "@/components";
import { getEventStatus, heldDaysUnknown } from "@/components/EventCard";
import { PARK_MAP_LABEL, PARK_MAP_PATH } from "./parks/parks";
import { REGION_KINDS, type RegionKind } from "./regions";
import { toEventSummary, type EventRow } from "./search/mappers";
import type { Page } from "./search/paging";
import type { Option } from "./search/repository";

export type HomeCategories = Record<RegionKind["kind"], readonly Option[]>;

export interface ShortcutInput {
  weekend: number;
  weekendKids: number;
  facilities: readonly Option[];
  spots: readonly Option[];
  season?: readonly ShortcutLink[];
}

export const WEEKEND_HREF = "/events?date=weekend";
export const WEEKEND_KIDS_HREF = "/events?date=weekend&category=kids";

function categoryShortcut(path: string, slug: string, categories: readonly Option[]): ShortcutLink[] {
  return categories.filter((c) => c.slug === slug).map((c) => ({ label: c.name, href: `${path}?category=${c.slug}` }));
}

function parkShortcuts(spots: readonly Option[]): ShortcutLink[] {
  const parks = categoryShortcut("/spots", "park", spots);
  return parks.length > 0 ? [...parks, { label: PARK_MAP_LABEL, href: PARK_MAP_PATH }] : [];
}

export function homeShortcuts({ weekend, weekendKids, facilities, spots, season = [] }: ShortcutInput): ShortcutLink[] {
  return [
    ...(weekendKids > 0 ? [{ label: "今週末の子供向けイベント", href: WEEKEND_KIDS_HREF }] : []),
    ...(weekend > 0 ? [{ label: "今週末のイベント", href: WEEKEND_HREF }] : []),
    ...season,
    ...parkShortcuts(spots),
    ...categoryShortcut("/facilities", "childcare", facilities),
    ...categoryShortcut("/facilities", "library", facilities),
  ];
}

export interface LinkGroup {
  label: string;
  links: ShortcutLink[];
}

export function categoryLinkGroups(categories: HomeCategories): LinkGroup[] {
  return REGION_KINDS.map(({ kind, label, segment }) => ({
    label,
    links: categories[kind].map((c) => ({ label: c.name, href: `/${segment}?category=${c.slug}` })),
  })).filter((group) => group.links.length > 0);
}

export const HOME_SECTION_SIZE = 6;

export const LONG_RUN_DAYS = 31;
const DAY_MS = 24 * 60 * 60 * 1000;

function withKnownDays(rows: readonly EventRow[]): EventRow[] {
  return rows.filter((row) => !heldDaysUnknown(toEventSummary(row).schedule));
}

export async function weekendRows(load: (page: number) => Promise<Pick<Page<EventRow>, "items" | "totalPages">>): Promise<{ items: EventRow[] }> {
  const items: EventRow[] = [];
  for (let page = 1; ; page += 1) {
    const result = await load(page);
    items.push(...result.items);
    if (page >= result.totalPages || withKnownDays(items).length >= HOME_SECTION_SIZE) return { items };
  }
}

export function weekendPicks(rows: readonly EventRow[], now: Date): EventRow[] {
  const rank = (row: EventRow) => {
    if (getEventStatus(toEventSummary(row), now.toISOString()) === "ended") return 2;
    return (Date.parse(row.next_ends_on) - Date.parse(row.next_starts_on)) / DAY_MS > LONG_RUN_DAYS ? 1 : 0;
  };
  return withKnownDays(rows).sort((a, b) => rank(a) - rank(b)).slice(0, HOME_SECTION_SIZE);
}
