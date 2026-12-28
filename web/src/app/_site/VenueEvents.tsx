import Link from "next/link";
import { placePath } from "@/lib/search/mappers";
import type { Venue } from "@/lib/venues";
import { EventDateRow, EventDateRows } from "./EventDateRows";
import "./VenueEvents.css";

export function VenueEvents({ venues, now }: { venues: readonly Venue[]; now: Date }) {
  if (venues.length === 0) return null;
  return (
    <section className="app__detail app__venues">
      <h2>会場から探す</h2>
      <ul className="app__venue-list">
        {venues.map(({ name, place, events }) => (
          <li key={place?.public_id ?? name}>
            <details>
              <summary>
                <span className="app__venue-name">{name}</span>
                <span>{`（${events.length}件）`}</span>
              </summary>
              <EventDateRows>
                {events.map((row) => (
                  <EventDateRow key={row.public_id} row={row} now={now} />
                ))}
              </EventDateRows>
              {place && (
                <p className="app__links">
                  <Link href={placePath(place.kind, place.public_id)}>{`${name}の情報`}</Link>
                </p>
              )}
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
