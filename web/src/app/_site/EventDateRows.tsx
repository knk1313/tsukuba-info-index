import { eventBadge, getEventStatus } from "@/components";
import { EventDateRow as DateRowView, type DateRow } from "@/area/EventDateRows";
import { emptyDay, timeText } from "@/lib/calendar";
import { addDays, tokyoToday } from "@/lib/search/dates";
import { toEventSummary, type EventRow } from "@/lib/search/mappers";

export { EventDateRows } from "@/area/EventDateRows";

const YEAR_DAYS = 365;

export function dateRow(row: EventRow, now: Date): DateRow {
  const event = toEventSummary(row);
  const status = getEventStatus(event, now.toISOString());
  const badge = eventBadge(event, now.toISOString());
  const { next_starts_on: from, next_ends_on: to } = row;
  const single = from === to;
  const hours = event.schedule?.kind === "period" ? event.schedule.hours : undefined;
  const time = single ? timeText({ starts_on: from, ends_on: to, start_time: row.next_start_time, end_time: row.next_end_time }) : hours ? `${hours.from}〜${hours.to}` : null;
  const marked = status !== "upcoming" && status !== "unknown" && (single || status !== "ongoing");
  const free = event.fee?.kind === "free";
  const { venue, municipality: city } = event;
  const today = tokyoToday(now);
  const { weekday, holiday } = emptyDay(from, today);
  return {
    href: event.href,
    name: event.title,
    from,
    to,
    weekday,
    holiday: Boolean(holiday),
    yearFrom: addDays(today, YEAR_DAYS),
    running: status === "ongoing" ? badge.label : null,
    badge: marked ? badge : null,
    time,
    venue,
    city,
    free,
  };
}

export function EventDateRow({ row, now }: { row: EventRow; now: Date }) {
  return <DateRowView row={dateRow(row, now)} />;
}
