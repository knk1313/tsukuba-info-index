import type { ReactNode } from "react";
import { ShortcutIcon } from "@/area/ShortcutIcon";
import type { ShortcutLink } from "@/components";
import { WEEKEND_HREF, WEEKEND_KIDS_HREF } from "@/lib/home";
import { SEASONS_PATH } from "@/lib/seasons";

const ICONS: Readonly<Record<string, ReactNode>> = {
  [WEEKEND_KIDS_HREF]: <ShortcutIcon name="balloon" />,
  [WEEKEND_HREF]: <ShortcutIcon name="weekend" />,
  [SEASONS_PATH]: <ShortcutIcon name="flower" />,
  [`${SEASONS_PATH}/ume`]: <ShortcutIcon name="ume" />,
  [`${SEASONS_PATH}/sakura`]: <ShortcutIcon name="sakura" />,
  "/spots?category=park": <ShortcutIcon name="tree" />,
  "/spots/map": <ShortcutIcon name="mapPin" />,
  "/calendar": <ShortcutIcon name="calendar" />,
  "/facilities?category=childcare": <ShortcutIcon name="childHouse" />,
  "/facilities?category=library": <ShortcutIcon name="book" />,
  "/areas": <ShortcutIcon name="areaMap" />,
  "/events": <ShortcutIcon name="calendar" />,
};

export function withIcons(links: readonly ShortcutLink[]): ShortcutLink[] {
  return links.map((link) => ({ ...link, icon: ICONS[link.href] }));
}
