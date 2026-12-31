import { VenueEvents as Venues } from "@/area/VenueEvents";
import { placePath } from "@/lib/search/mappers";
import type { Venue } from "@/lib/venues";
import { dateRow } from "./EventDateRows";

export function VenueEvents({ venues, now }: { venues: readonly Venue[]; now: Date }) {
  return (
    <Venues
      venues={venues.map(({ name, place, events }) => ({
        key: place?.public_id ?? name,
        name,
        href: place ? placePath(place.kind, place.public_id) : null,
        events: events.map((row) => ({ key: row.public_id, ...dateRow(row, now) })),
      }))}
    />
  );
}
