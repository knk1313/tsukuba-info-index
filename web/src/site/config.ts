import type { PlaceKind } from "@/lib/places";
import type { PlaceAmenityFilter } from "@/lib/search/params";

export interface SiteConfig {
  name: string;
  ownUrl: string | null;
  defaultUrl: string;
  authRealm: string;
  prefecture: string;
  schema: string;
  around: string;
  covered: string;
  calendarCovered: string;
  calendarLongHeading: string;
  regionWord: string;
  regionGroupsNote: string;
  noEventsNote: string;
  facilityKinds: string;
  facilityExamples: string;
  mapPages: string;
  mapThings: string;
  description: string;
  homeHeading: readonly string[];
  amenityFilters: Record<PlaceKind, readonly PlaceAmenityFilter[]>;
  feeFilter: Record<PlaceKind, boolean>;
}
