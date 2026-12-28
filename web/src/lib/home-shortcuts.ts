import type { ShortcutLink } from "@/components";
import { WEEKEND_HREF, WEEKEND_KIDS_HREF } from "./home";
import { SEASONS_PATH } from "./seasons";

export const SHORTCUT_TILES = 6;
const TILES_PER_ROW = 3;

const PARKS_HREF = "/spots?category=park";
const PARK_MAP_HREF = "/spots/map";
const AREAS_LINK: ShortcutLink = { label: "地域から探す", href: "/areas" };
const EVENTS_LINK: ShortcutLink = { label: "これからのイベント", href: "/events" };

export function spareShortcuts({ events, cities }: { events: number; cities: number }): ShortcutLink[] {
  return [...(cities > 0 ? [AREAS_LINK] : []), ...(events > 0 ? [EVENTS_LINK] : [])];
}

function importance(href: string, hasParkMap: boolean): number {
  const order = [
    WEEKEND_KIDS_HREF,
    WEEKEND_HREF,
    SEASONS_PATH,
    `${SEASONS_PATH}/`,
    hasParkMap ? PARK_MAP_HREF : PARKS_HREF,
    "/facilities?category=library",
    "/facilities?category=childcare",
    PARKS_HREF,
    AREAS_LINK.href,
    EVENTS_LINK.href,
  ];
  const rank = order.findIndex((known) => (known.endsWith("/") ? href.startsWith(known) : href === known));
  return rank === -1 ? order.length : rank;
}

export function pickShortcuts(links: readonly ShortcutLink[]): ShortcutLink[] {
  const hasParkMap = links.some(({ href }) => href === PARK_MAP_HREF);
  const size = links.length >= SHORTCUT_TILES ? SHORTCUT_TILES : links.length - (links.length > TILES_PER_ROW ? links.length % TILES_PER_ROW : 0);
  const kept = [...links].sort((a, b) => importance(a.href, hasParkMap) - importance(b.href, hasParkMap)).slice(0, size);
  return links.filter((link) => kept.includes(link));
}
