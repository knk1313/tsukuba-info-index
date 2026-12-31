import type { Metadata } from "next";
import { Calendar } from "@/area/Calendar";
import { CALENDAR_PATH, calendarDays, calendarMonths, longRuns, monthsLabel, type CalendarEvent } from "@/lib/calendar";
import { breadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { regionMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/site";

export { DayStrip } from "@/area/Calendar";

const HEADING = `${SITE.around}のイベントカレンダー`;
export const LONG_HEADING = SITE.calendarLongHeading;
const BREADCRUMBS = [{ label: "ホーム", href: "/" }, { label: "イベント", href: "/events" }, { label: "カレンダー" }];

export function calendarMetadata(now: Date): Metadata {
  const months = monthsLabel(now);
  const description = `${months}に${SITE.calendarCovered}で開かれるイベントの日程。日ごとの件数と開始時刻、無料の催し、子供向けの催し。`;
  return regionMetadata(CALENDAR_PATH, `${HEADING} ${months}`, description, true);
}

export function CalendarContent({ events, now }: { events: readonly CalendarEvent[]; now: Date }) {
  const days = calendarDays(events, now);
  return (
    <Calendar title={HEADING} breadcrumbs={BREADCRUMBS} longHeading={LONG_HEADING} days={days} months={calendarMonths(days)} long={longRuns(events, now)}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd(BREADCRUMBS, CALENDAR_PATH)) }} />
    </Calendar>
  );
}
