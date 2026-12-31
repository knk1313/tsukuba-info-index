import { endDay } from "../search/dates";
import { absoluteUrl, SITE_NAME } from "./config";
import { SITE } from "@/site";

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
  ongoing: "https://schema.org/EventScheduled",
  ended: "https://schema.org/EventScheduled",
};

export interface EventOccurrenceLd {
  starts_on: string;
  ends_on: string;
  start_time: string | null;
  end_time: string | null;
  days_known?: boolean;
}

export interface EventLdInput {
  name: string;
  path: string;
  description: string | null;
  occurrences: readonly EventOccurrenceLd[];
  eventStatus: string;
  venueName: string | null;
  address: string | null;
  city: string | null;
  isFree: boolean | null;
  over?: boolean;
  officialUrl: string | null;
}

export const EVENT_LD_LIMIT = 10;

function japanTime(date: string, time: string | null): string {
  return time ? `${date}T${time.slice(0, 5)}:00+09:00` : date;
}

export function eventJsonLd(input: EventLdInput): Json[] {
  if (!(input.venueName || input.address || input.city)) return [];
  const location = compact({
    "@type": "Place",
    name: input.venueName ?? input.city,
    address: compact({
      "@type": "PostalAddress",
      streetAddress: input.address,
      addressLocality: input.city,
      addressRegion: SITE.prefecture,
      addressCountry: "JP",
    }),
  });
  const dated = input.occurrences.filter((o) => o.days_known !== false || o.starts_on === o.ends_on);
  return dated.slice(0, EVENT_LD_LIMIT).map((occurrence) =>
    compact({
      "@context": "https://schema.org",
      "@type": "Event",
      name: input.name,
      description: input.description,
      url: absoluteUrl(input.path),
      startDate: japanTime(occurrence.starts_on, occurrence.start_time),
      endDate: japanTime(
        endDay(occurrence.starts_on, occurrence.ends_on, occurrence.start_time, occurrence.end_time),
        occurrence.end_time,
      ),
      eventStatus: EVENT_STATUS[input.eventStatus],
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      isAccessibleForFree: input.isFree ?? undefined,
      offers: input.isFree && !input.over && input.eventStatus !== "cancelled"
        ? { "@type": "Offer", price: 0, priceCurrency: "JPY", availability: "https://schema.org/InStock", url: absoluteUrl(input.path) }
        : undefined,
      sameAs: input.officialUrl,
      location,
    }),
  );
}

const PLACE_TYPES: Record<string, string> = {
  library: "Library",
  sports: "SportsActivityLocation",
  culture: "CivicStructure",
  "community-center": "CivicStructure",
  "study-space": "CivicStructure",
  childcare: "CivicStructure",
  park: "Park",
  tourist: "TouristAttraction",
  viewpoint: "TouristAttraction",
  museum: "Museum",
  coworking: "LocalBusiness",
  "study-room": "CivicStructure",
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
  description: string | null;
  isFree: boolean | null;
}

export function placeJsonLd(input: PlaceLdInput): Json {
  return compact({
    "@context": "https://schema.org",
    "@type": PLACE_TYPES[input.categorySlug ?? ""] ?? "Place",
    name: input.name,
    description: input.description,
    url: absoluteUrl(input.path),
    sameAs: input.officialUrl,
    isAccessibleForFree: input.isFree ?? undefined,
    address: compact({
      "@type": "PostalAddress",
      streetAddress: input.address,
      addressLocality: input.city,
      addressRegion: SITE.prefecture,
      addressCountry: "JP",
    }),
    geo:
      input.latitude !== null && input.longitude !== null
        ? { "@type": "GeoCoordinates", latitude: input.latitude, longitude: input.longitude }
        : undefined,
  });
}

export function websiteJsonLd(): Json {
  return { "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: absoluteUrl("/"), inLanguage: "ja" };
}

export interface WebPageLdInput {
  path: string;
  name: string;
  description: string;
  lastVerifiedAt: string | null;
  sources: readonly { name: string; url?: string | null }[];
}

export function webPageJsonLd(input: WebPageLdInput): Json {
  return compact({
    "@context": "https://schema.org",
    "@type": "WebPage",
    url: absoluteUrl(input.path),
    name: input.name,
    description: input.description,
    inLanguage: "ja",
    dateModified: input.lastVerifiedAt,
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: absoluteUrl("/") },
    isBasedOn: input.sources
      .filter((source): source is { name: string; url: string } => Boolean(source.url))
      .map((source) => ({ "@type": "CreativeWork", name: source.name, url: source.url })),
  });
}
