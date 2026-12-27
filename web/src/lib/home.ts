import type { ShortcutLink } from "@/components";
import { REGION_KINDS, type RegionKind } from "./regions";
import type { Option } from "./search/repository";

export type HomeCategories = Record<RegionKind["kind"], readonly Option[]>;

export interface ShortcutInput {
  weekend: number;
  weekendKids: number;
  facilities: readonly Option[];
  spots: readonly Option[];
}

export const WEEKEND_HREF = "/events?date=weekend";
export const WEEKEND_KIDS_HREF = "/events?date=weekend&category=kids";

function categoryShortcut(path: string, slug: string, categories: readonly Option[]): ShortcutLink[] {
  return categories.filter((c) => c.slug === slug).map((c) => ({ label: c.name, href: `${path}?category=${c.slug}` }));
}

export function homeShortcuts({ weekend, weekendKids, facilities, spots }: ShortcutInput): ShortcutLink[] {
  return [
    ...(weekendKids > 0 ? [{ label: "今週末の子供向けイベント", href: WEEKEND_KIDS_HREF }] : []),
    ...(weekend > 0 ? [{ label: "今週末のイベント", href: WEEKEND_HREF }] : []),
    ...categoryShortcut("/spots", "park", spots),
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
