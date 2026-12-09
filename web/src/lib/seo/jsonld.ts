import { absoluteUrl, SITE_NAME } from "./config";

type Json = Record<string, unknown>;

export function serializeJsonLd(data: Json | Json[]): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function compact(data: Json): Json {
  return Object.fromEntries(
    Object.entries(data).filter(([, value]) => value !== null && value !== undefined && !(Array.isArray(value) && value.length === 0)),
  );
}

export interface Crumb {
  label: string;
  href?: string;
}

export function breadcrumbJsonLd(items: readonly Crumb[], currentPath: string): Json {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.label,
      item: absoluteUrl(item.href ?? currentPath),
    })),
  };
}

const EVENT_STATUS: Record<string, string> = {
  cancelled: "https://schema.org/EventCancelled",
  postponed: "https://schema.org/EventPostponed",
  scheduled: "https://schema.org/EventScheduled",
};

export interface EventLdInput {
  name: string;
  path: string;
  startDate: string | null;
  endDate: string | null;
  eventStatus: string;
  venueName: string | null;
  address: string | null;
  city: string | null;
  isFree: boolean | null;
  officialUrl: string | null;
}

export function eventJsonLd(input: EventLdInput): Json | null {
  if (!input.startDate || !(input.venueName || input.address || input.city)) return null;
  return compact({
    "@context": "https://schema.org",
    "@type": "Event",
    name: input.name,
    url: absoluteUrl(input.path),
    startDate: input.startDate,
    endDate: input.endDate,
    eventStatus: EVENT_STATUS[input.eventStatus],
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    isAccessibleForFree: input.isFree ?? undefined,
    sameAs: input.officialUrl,
    location: compact({
      "@type": "Place",
      name: input.venueName ?? input.city,
      address: compact({
        "@type": "PostalAddress",
        streetAddress: input.address,
        addressLocality: input.city,
        addressRegion: "茨城県",
        addressCountry: "JP",
      }),
    }),
  });
}

const PLACE_TYPES: Record<string, string> = {
  library: "Library",
  sports: "SportsActivityLocation",
  culture: "CivicStructure",
  "community-center": "CivicStructure",
  "study-space": "CivicStructure",
  park: "Park",
  museum: "Museum",
  coworking: "LocalBusiness",
};

export interface PlaceLdInput {
  name: string;
  path: string;
  categorySlug: string | null;
  address: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  officialUrl: string | null;
}

export function placeJsonLd(input: PlaceLdInput): Json {
  return compact({
    "@context": "https://schema.org",
    "@type": PLACE_TYPES[input.categorySlug ?? ""] ?? "Place",
    name: input.name,
    url: absoluteUrl(input.path),
    sameAs: input.officialUrl,
    address: compact({
      "@type": "PostalAddress",
      streetAddress: input.address,
      addressLocality: input.city,
      addressRegion: "茨城県",
      addressCountry: "JP",
    }),
    geo:
      input.latitude !== null && input.longitude !== null
        ? { "@type": "GeoCoordinates", latitude: input.latitude, longitude: input.longitude }
        : undefined,
  });
}

export function websiteJsonLd(): Json {
  return { "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: absoluteUrl("/") };
}
