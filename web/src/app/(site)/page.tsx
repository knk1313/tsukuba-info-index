import { PageTitle } from "@/area/PageText";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/area/EmptyState";
import { categoriesWithRecords } from "../_site/CategoryLinks";
import { HomeContent } from "../_site/HomeContent";
import { SeasonHero } from "../_site/SeasonLook";
import { calendarDays, stripDays, type CalendarDay } from "@/lib/calendar";
import { featuredFirst } from "@/lib/featured";
import { HOME_SECTION_SIZE } from "@/lib/home";
import { withRecords } from "@/lib/regions";
import { parseEventQuery, parsePlaceQuery } from "@/lib/search/params";
import { calendarEvents, featuredPlaces, listCategories, listCities, regionCounts, searchEvents, searchPlaces } from "@/lib/search/repository";
import { serializeJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";
import { weekendTimetable, type Weekend } from "@/lib/weekend";


export const metadata = { alternates: { canonical: "/" } };

export default function HomePage() {
  return (
    <main className="app__main">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(websiteJsonLd()) }} />
      <SeasonHero>
        <PageTitle keepWords>
          つくば周辺の<wbr />
          イベント・<wbr />
          公共施設・<wbr />
          公園を探す
        </PageTitle>
      </SeasonHero>
      <Suspense fallback={<EmptyState>読み込んでいます</EmptyState>}>
        <HomeSections />
      </Suspense>
    </main>
  );
}

async function daysAhead(now: Date): Promise<{ days: CalendarDay[]; weekend: Weekend | null }> {
  try {
    const events = await calendarEvents(now);
    const days = calendarDays(events, now);
    return { days: stripDays(days), weekend: weekendTimetable(days, events, now) };
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return { days: [], weekend: null };
  }
}

async function HomeSections() {
  await connection();
  const now = new Date();
  const placeCategories = (kind: "facility" | "spot" | "workspace") =>
    categoriesWithRecords(listCategories(kind), async (c) => (await searchPlaces(kind, parsePlaceQuery({ category: c.slug }), 1)).total > 0);
  const [ahead, latest, featured, facilities, spots, cities, event, facility, spot, workspace] = await Promise.all([
    daysAhead(now),
    searchEvents(parseEventQuery({ sort: "new" }), now, HOME_SECTION_SIZE),
    featuredPlaces(),
    searchPlaces("facility", parsePlaceQuery({ sort: "new" }), HOME_SECTION_SIZE),
    searchPlaces("spot", parsePlaceQuery({}), HOME_SECTION_SIZE),
    listCities().then((all) => withRecords(all, regionCounts)),
    categoriesWithRecords(listCategories("event"), async (c) => (await searchEvents(parseEventQuery({ category: c.slug }), now, 1)).total > 0),
    placeCategories("facility"),
    placeCategories("spot"),
    placeCategories("workspace"),
  ]);
  return (
    <HomeContent
      data={{
        ...ahead,
        latest,
        facilities: featuredFirst(featured.facility, facilities.items, HOME_SECTION_SIZE),
        spots: featuredFirst(featured.spot, spots.items, HOME_SECTION_SIZE),
        cities,
        categories: { event, facility, spot, workspace },
      }}
      now={now}
    />
  );
}
