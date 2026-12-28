import { connection } from "next/server";
import { Suspense } from "react";
import { categoriesWithRecords } from "../_site/CategoryLinks";
import { HomeContent } from "../_site/HomeContent";
import { SeasonHero } from "../_site/SeasonLook";
import { HOME_SECTION_SIZE, weekendRows } from "@/lib/home";
import { withRecords } from "@/lib/regions";
import { parseEventQuery, parsePlaceQuery, type RawParams } from "@/lib/search/params";
import { listCategories, listCities, regionCounts, searchEvents, searchPlaces } from "@/lib/search/repository";
import { serializeJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";


export const metadata = { alternates: { canonical: "/" } };

const WEEKEND_CANDIDATES = 100;

export default function HomePage() {
  return (
    <main className="app__main">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(websiteJsonLd()) }} />
      <SeasonHero>
        <h1 className="app__page-title app__home-title">
          つくば周辺の<wbr />
          イベント・<wbr />
          公共施設・<wbr />
          公園を探す
        </h1>
      </SeasonHero>
      <Suspense fallback={<p className="app__empty">読み込んでいます</p>}>
        <HomeSections />
      </Suspense>
    </main>
  );
}

async function HomeSections() {
  await connection();
  const now = new Date();
  const placeCategories = (kind: "facility" | "spot" | "workspace") =>
    categoriesWithRecords(listCategories(kind), async (c) => (await searchPlaces(kind, parsePlaceQuery({ category: c.slug }), 1)).total > 0);
  const loadWeekend = (filter: RawParams = {}) =>
    weekendRows((page) => searchEvents({ ...parseEventQuery({ date: "weekend", ...filter }), page }, now, WEEKEND_CANDIDATES));
  const [weekend, weekendKids, latest, facilities, spots, cities, event, facility, spot, workspace] = await Promise.all([
    loadWeekend(),
    loadWeekend({ category: "kids" }),
    searchEvents(parseEventQuery({ sort: "new" }), now, HOME_SECTION_SIZE),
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
      data={{ weekend, weekendKids, latest, facilities: facilities.items, spots: spots.items, cities, categories: { event, facility, spot, workspace } }}
      now={now}
    />
  );
}
