import { Link } from "../platform/link";
import { EventDateRow, EventDateRows, type DateRow } from "./EventDateRows";
import "./VenueEvents.css";

export interface VenueRow {
  key: string;
  name: string;
  href: string | null;
  events: readonly (DateRow & { key: string })[];
}

export function VenueEvents({ venues }: { venues: readonly VenueRow[] }) {
  if (venues.length === 0) return null;
  return (
    <section className="app__detail app__venues">
      <h2>会場から探す</h2>
      <ul className="app__venue-list">
        {venues.map(({ key, name, href, events }) => (
          <li key={key}>
            <details>
              <summary>
                <span className="app__venue-name">{name}</span>
                <span>{`（${events.length}件）`}</span>
              </summary>
              <EventDateRows>
                {events.map((row) => (
                  <EventDateRow key={row.key} row={row} />
                ))}
              </EventDateRows>
              {href && (
                <p className="app__links">
                  <Link href={href}>{`${name}の情報`}</Link>
                </p>
              )}
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
