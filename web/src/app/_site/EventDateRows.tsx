import type { ReactNode } from "react";
import { StatusBadge, eventBadge, getEventStatus } from "@/components";
import { cx } from "@/components/cx";
import { emptyDay, monthDay, timeText } from "@/lib/calendar";
import { addDays, tokyoToday } from "@/lib/search/dates";
import { toEventSummary, type EventRow } from "@/lib/search/mappers";
import { WEEKDAYS } from "@/lib/seasons";
import "./EventDateRows.css";

const YEAR_DAYS = 365;

function LeafDate({ date, text, prefix = "", today }: { date: string; text?: string; prefix?: string; today: string }) {
  if (date < addDays(today, YEAR_DAYS)) return <time dateTime={date}>{`${prefix}${text ?? monthDay(date)}`}</time>;
  return (
    <time dateTime={date}>
      <span className="app__date-small">{`${prefix}${date.slice(0, 4)}/`}</span>
      <span>{monthDay(date)}</span>
    </time>
  );
}

function DateLeaf({ from, to, running, today }: { from: string; to: string; running: string | null; today: string }) {
  if (from === to) {
    const { weekday, holiday } = emptyDay(from, today);
    const tone = weekday === 0 || holiday ? "is-off" : weekday === 6 && "is-saturday";
    return (
      <p className={cx("app__date-leaf", tone)}>
        <LeafDate date={from} today={today} />
        <span className="app__date-small">{`${WEEKDAYS[weekday]}${holiday ? "祝" : ""}`}</span>
      </p>
    );
  }
  if (running)
    return (
      <p className="app__date-leaf is-run">
        <LeafDate date={to} prefix="〜" today={today} />
        <span className="app__date-small">{running}</span>
      </p>
    );
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return (
    <p className="app__date-leaf is-run">
      <time dateTime={from}>{monthDay(from)}</time>
      <LeafDate date={to} prefix="〜" text={sameMonth ? String(Number(to.slice(8))) : undefined} today={today} />
    </p>
  );
}

export function EventDateRow({ row, now }: { row: EventRow; now: Date }) {
  const event = toEventSummary(row);
  const status = getEventStatus(event, now.toISOString());
  const badge = eventBadge(event, now.toISOString());
  const { next_starts_on: from, next_ends_on: to } = row;
  const single = from === to;
  const time = single ? timeText({ starts_on: from, ends_on: to, start_time: row.next_start_time, end_time: row.next_end_time }) : null;
  const marked = status !== "upcoming" && status !== "unknown" && (single || status !== "ongoing");
  const free = event.fee?.kind === "free";
  const { venue, municipality: city } = event;
  return (
    <li className="app__date-row">
      <DateLeaf from={from} to={to} running={status === "ongoing" ? badge.label : null} today={tokyoToday(now)} />
      <div className="app__date-body">
        <h3 className="app__date-name">
          <a href={event.href}>{event.title}</a>
        </h3>
        {(marked || time || venue || city || free) && (
          <p className="app__date-meta">
            {marked && <StatusBadge label={badge.label} tone={badge.tone} />}
            {time && <span className="app__date-time">{time}</span>}
            {(venue || city) && (
              <span className="app__date-place">
                {venue && <span className="app__date-venue">{venue}</span>}
                {city && <span>{`${venue ? "・" : ""}${city}`}</span>}
              </span>
            )}
            {free && <span className="app__date-free">無料</span>}
          </p>
        )}
      </div>
    </li>
  );
}

export function EventDateRows({ children }: { children: ReactNode }) {
  return <ul className="app__date-rows">{children}</ul>;
}
