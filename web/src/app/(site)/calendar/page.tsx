import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { CalendarContent, calendarMetadata } from "../../_site/Calendar";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG } from "@/lib/search/cache";
import { calendarEvents } from "@/lib/search/repository";

export async function generateMetadata(): Promise<Metadata> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  return calendarMetadata(new Date());
}

export default async function CalendarPage() {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  const now = new Date();
  return (
    <main className="app__main">
      <CalendarContent events={await calendarEvents(now)} now={now} />
    </main>
  );
}
