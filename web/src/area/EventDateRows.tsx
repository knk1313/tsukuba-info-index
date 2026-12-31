import type { ReactNode } from "react";
import { cx } from "../components/cx";
import { StatusBadge, type StatusBadgeTone } from "../components/StatusBadge";
import { monthDay } from "./calendarDays";
import "./EventDateRows.css";

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

export interface DateRow {
  href: string;
  name: string;
  from: string;
  to: string;
  weekday: number;
  holiday: boolean;
  yearFrom: string;
  running: string | null;
  badge: { label: string; tone: StatusBadgeTone } | null;
  time: string | null;
  venue?: string | null;
  city?: string | null;
  free: boolean;
}

function LeafDate({ date, text, prefix = "", yearFrom }: { date: string; text?: string; prefix?: string; yearFrom: string }) {
  if (date < yearFrom) return <time dateTime={date}>{`${prefix}${text ?? monthDay(date)}`}</time>;
  return (
    <time dateTime={date}>
      <span className="app__date-small">{`${prefix}${date.slice(0, 4)}/`}</span>
      <span>{monthDay(date)}</span>
    </time>
  );
}

function DateLeaf({ from, to, weekday, holiday, running, yearFrom }: Pick<DateRow, "from" | "to" | "weekday" | "holiday" | "running" | "yearFrom">) {
  if (from === to) {
    const tone = weekday === 0 || holiday ? "is-off" : weekday === 6 && "is-saturday";
    return (
      <p className={cx("app__date-leaf", tone)}>
        <LeafDate date={from} yearFrom={yearFrom} />
        <span className="app__date-small">{`${WEEKDAYS[weekday]}${holiday ? "祝" : ""}`}</span>
      </p>
    );
  }
  if (running)
    return (
      <p className="app__date-leaf is-run">
        <LeafDate date={to} prefix="〜" yearFrom={yearFrom} />
        <span className="app__date-small">{running}</span>
      </p>
    );
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return (
    <p className="app__date-leaf is-run">
      <time dateTime={from}>{monthDay(from)}</time>
      <LeafDate date={to} prefix="〜" text={sameMonth ? String(Number(to.slice(8))) : undefined} yearFrom={yearFrom} />
    </p>
  );
}

export function EventDateRow({ row }: { row: DateRow }) {
  const { href, name, badge, time, venue, city, free } = row;
  return (
    <li className="app__date-row">
      <DateLeaf {...row} />
      <div className="app__date-body">
        <h3 className="app__date-name">
          <a href={href}>{name}</a>
        </h3>
        {(badge || time || venue || city || free) && (
          <p className="app__date-meta">
            {badge && <StatusBadge label={badge.label} tone={badge.tone} />}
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
