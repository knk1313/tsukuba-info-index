import type { ReactNode } from "react";
import { cx } from "./cx";
import { endOfTokyoDay, formatEventSchedule, parseInstant, startOfTokyoDay, type EventSchedule } from "./format";
import { CalendarIcon, MapPinIcon, YenIcon } from "./icons";
import { StatusBadge, type StatusBadgeTone } from "./StatusBadge";
import "./EventCard.css";

export type { EventSchedule } from "./format";

export const EVENT_CARD_LAYOUTS = ["list", "compact"] as const;
export type EventCardLayout = (typeof EVENT_CARD_LAYOUTS)[number];

export const EVENT_STATUSES = ["upcoming", "ongoing", "ended", "cancelled", "rescheduled", "unknown"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const EVENT_STATUS_BADGES: Record<EventStatus, { label: string; tone: StatusBadgeTone }> = {
  upcoming: { label: "開催前", tone: "info" },
  ongoing: { label: "開催中", tone: "success" },
  ended: { label: "終了", tone: "muted" },
  cancelled: { label: "中止", tone: "danger" },
  rescheduled: { label: "日程変更", tone: "warning" },
  unknown: { label: "不明", tone: "neutral" },
};

export type EventFee =
  | { kind: "free" }
  | { kind: "paid"; amount: number | null; note?: string | null };

export interface EventSummary {
  id: string;
  title: string;
  href: string;
  schedule: EventSchedule | null;
  venue?: string | null;
  municipality?: string | null;
  category?: string | null;
  fee: EventFee | null;
  audiences?: readonly string[];
  status?: "scheduled" | "cancelled" | "rescheduled" | null;
}

export interface EventCardProps {
  event: EventSummary;
  now?: string;
  layout?: EventCardLayout;
  headingLevel?: 2 | 3 | 4;
  footer?: ReactNode;
  className?: string;
}

function scheduleRange(schedule: EventSchedule): { start: number; end: number } | null {
  if (schedule.kind === "allDay") {
    const date = parseInstant(schedule.date);
    return date ? { start: startOfTokyoDay(date).getTime(), end: endOfTokyoDay(date).getTime() } : null;
  }
  const start = parseInstant(schedule.start);
  if (!start) return null;
  if (schedule.kind === "period") {
    const end = parseInstant(schedule.end);
    return end ? { start: startOfTokyoDay(start).getTime(), end: endOfTokyoDay(end).getTime() } : null;
  }
  if (schedule.end == null) return { start: start.getTime(), end: endOfTokyoDay(start).getTime() };
  const end = parseInstant(schedule.end);
  return end ? { start: start.getTime(), end: end.getTime() } : null;
}

export function getEventStatus(event: Pick<EventSummary, "schedule" | "status">, now?: string): EventStatus {
  if (event.status === "cancelled" || event.status === "rescheduled") return event.status;
  const at = now === undefined ? null : parseInstant(now);
  const range = event.schedule ? scheduleRange(event.schedule) : null;
  if (!at || !range) return "unknown";
  const t = at.getTime();
  if (t < range.start) return "upcoming";
  if (t < range.end) return "ongoing";
  return "ended";
}

const HELD_DAYS_UNKNOWN_FROM = 180;
const DAY_MS = 24 * 60 * 60 * 1000;

export function heldDaysUnknown(schedule: EventSchedule | null): boolean {
  if (schedule?.kind === "period" && schedule.daysUnknown) return true;
  const range = schedule?.kind === "period" ? scheduleRange(schedule) : null;
  return range !== null && (range.end - range.start) / DAY_MS >= HELD_DAYS_UNKNOWN_FROM;
}

export function eventBadge(event: Pick<EventSummary, "schedule" | "status">, now?: string): { label: string; tone: StatusBadgeTone } {
  const status = getEventStatus(event, now);
  return status === "ongoing" && heldDaysUnknown(event.schedule) ? { label: "期間中", tone: "neutral" } : EVENT_STATUS_BADGES[status];
}

const yen = new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY" });

export function formatEventFee(fee: EventFee | null): string {
  if (!fee) return "料金不明";
  if (fee.kind === "free") return "無料";
  const amount = fee.amount === null ? "有料" : `有料 ${yen.format(fee.amount)}`;
  return fee.note ? `${amount}（${fee.note}）` : amount;
}

function eventPlace(venue?: string | null, municipality?: string | null): string | null {
  if (venue && municipality) return `${venue}（${municipality}）`;
  return venue || municipality || null;
}

function EventRow({ icon, label, value }: { icon: ReactNode; label: string; value: string | null }) {
  if (!value)
    return (
      <div className="bu-event__row" aria-hidden="true">
        <dt></dt>
        <dd></dd>
      </div>
    );
  return (
    <div className="bu-event__row">
      <dt>
        {icon}
        <span className="bu-event__sr">{label}</span>
      </dt>
      <dd>{value}</dd>
    </div>
  );
}

export function EventCard({ event, now, layout = "list", headingLevel = 3, footer, className }: EventCardProps) {
  const Heading = `h${headingLevel}` as const;
  const status = getEventStatus(event, now);
  const badge = eventBadge(event, now);
  const compact = layout === "compact";
  const schedule = event.schedule ? formatEventSchedule(event.schedule) : null;
  const place = compact ? event.municipality || null : eventPlace(event.venue, event.municipality);
  const fee = event.fee ? formatEventFee(event.fee) : null;
  const audiences = event.audiences ?? [];

  return (
    <article className={cx("bu-event", `bu-event--${layout}`, status === "ended" && "is-ended", className)}>
      <div className="bu-event__top">
        <StatusBadge label={badge.label} tone={badge.tone} />
        {!compact && event.category && <span className="bu-event__category">{event.category}</span>}
      </div>
      <Heading className="bu-event__title">
        <a href={event.href}>{event.title}</a>
      </Heading>
      <dl className="bu-event__meta">
        <EventRow icon={<CalendarIcon size={15} />} label="日時" value={schedule} />
        <EventRow icon={<MapPinIcon size={15} />} label="場所" value={place} />
        {!compact && <EventRow icon={<YenIcon size={15} />} label="料金" value={fee} />}
      </dl>
      <div className="bu-event__audience-slot">
        {compact && event.fee?.kind === "free" && <span className="bu-event__free">無料</span>}
        {audiences.length > 0 && (
          <ul className="bu-event__audiences" aria-label="対象">
            {audiences.map((audience) => (
              <li key={audience}>{audience}</li>
            ))}
          </ul>
        )}
      </div>
      {footer && <div className="bu-event__footer">{footer}</div>}
    </article>
  );
}
