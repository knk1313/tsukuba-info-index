import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/area/EmptyState";
import { CalendarContent, calendarMetadata } from "../../_site/Calendar";
import { GoToHash } from "../../_site/GoToHash";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG } from "@/lib/search/cache";
import { tokyoToday } from "@/lib/search/dates";
import { calendarEvents } from "@/lib/search/repository";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  return calendarMetadata(new Date());
}

export default function CalendarPage() {
  return (
    <main className="app__main">
      <Suspense fallback={<EmptyState>カレンダーを読み込んでいます</EmptyState>}>
        <CalendarToday />
      </Suspense>
    </main>
  );
}

async function CalendarToday() {
  await connection();
  return <CalendarOfDay day={tokyoToday(new Date())} />;
}

async function CalendarOfDay({}: { day: string }) {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  const now = new Date();
  return (
    <>
      <CalendarContent events={await calendarEvents(now)} now={now} />
      <GoToHash />
    </>
  );
}
