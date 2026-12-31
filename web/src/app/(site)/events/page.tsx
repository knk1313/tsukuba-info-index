import { PageTitle } from "@/area/PageText";
import Link from "next/link";
import type { Metadata } from "next";
import { io } from "next/cache";
import { connection } from "next/server";
import { Suspense } from "react";
import { EventCard, FilterPanel, Pagination, SortSelect, hiddenFieldsFrom } from "@/components";
import { LaterCategoryLinks, categoriesWithRecords } from "../../_site/CategoryLinks";
import { eventFilterGroups } from "../../_site/filters";
import { withRecords } from "@/lib/regions";
import { resolveDatePreset } from "@/lib/search/dates";
import { toEventSummary } from "@/lib/search/mappers";
import { EVENT_SORTS, pageHref, parseEventQuery, toSearchParams, type RawParams } from "@/lib/search/params";
import { listCategories, listCities, regionCounts, searchEvents } from "@/lib/search/repository";
import { listLanding, listMetadata, namesPageNumber, type ListLanding } from "@/lib/seo/metadata";
import { CardGrid } from "@/area/CardGrid";
import { EmptyState } from "@/area/EmptyState";
import { ResultsBar, ResultsLayout } from "@/area/ResultsLayout";

const HEADING = "イベントを探す";

async function eventLanding(params: RawParams, now: Date): Promise<ListLanding | null> {
  return listLanding(params, {
    subject: "イベント",
    categories: await listCategories("event"),
    weekend: resolveDatePreset("weekend", now),
  });
}

export async function generateMetadata({ searchParams }: PageProps<"/events">): Promise<Metadata> {
  const params = await searchParams;
  await io();
  const now = new Date();
  const landing = await eventLanding(params, now);
  const shown = landing || namesPageNumber(params, landing) ? await searchEvents(parseEventQuery(params), now) : null;
  return listMetadata(
    LIST_PATH,
    params,
    "つくば周辺のイベントを探す",
    "つくば市と周辺の市町村で開かれるイベントを、開催日、市町村、種類、料金で探せます。出典と最終確認日時つきです。",
    { landing, count: shown?.total ?? 0, shownPage: shown?.page },
  );
}

const LIST_PATH = "/events";
const FILTER_NAMES = ["date", "city", "category", "fee"];

export default function EventsPage({ searchParams }: PageProps<"/events">) {
  return (
    <main className="app__main">
      <Suspense fallback={<PageTitle>{HEADING}</PageTitle>}>
        <EventsHeading searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<EmptyState>イベントを読み込んでいます</EmptyState>}>
        <EventResults searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function EventsHeading({ searchParams }: { searchParams: Promise<RawParams> }) {
  const params = await searchParams;
  await io();
  const landing = await eventLanding(params, new Date());
  return <PageTitle>{landing?.heading ?? HEADING}</PageTitle>;
}

async function EventResults({ searchParams }: { searchParams: Promise<RawParams> }) {
  await connection();
  const params = await searchParams;
  const query = parseEventQuery(params);
  const now = new Date();
  const [result, cities, categories] = await Promise.all([
    searchEvents(query, now),
    listCities().then((all) => withRecords(all, regionCounts, query.cities)),
    listCategories("event"),
  ]);
  const search = toSearchParams(params);
  return (
    <ResultsLayout
      filter={
        <FilterPanel
          breakpoint={960}
          groups={eventFilterGroups(cities, categories)}
          values={params}
          action={LIST_PATH}
          clearHref={LIST_PATH}
          hiddenFields={hiddenFieldsFrom(search, [...FILTER_NAMES, "page"])}
        />
      }
    >
      <ResultsBar
        summary={
          <>
            {query.q ? `「${query.q}」で ` : ""}
            {result.total}件
          </>
        }
        sort={
          <SortSelect
            options={EVENT_SORTS}
            value={query.sort}
            action={LIST_PATH}
            hiddenFields={hiddenFieldsFrom(search, ["sort", "page"])}
          />
        }
      />
      {result.items.length === 0 ? (
        <EmptyState>
          条件に合うイベントはありません。<Link href={LIST_PATH}>条件をクリア</Link>
        </EmptyState>
      ) : (
        <CardGrid>
          {result.items.map((row) => (
            <EventCard
              key={row.public_id}
              event={toEventSummary(row)}
              now={now.toISOString()}
              headingLevel={2}
            />
          ))}
        </CardGrid>
      )}
      <Pagination
        page={result.page}
        totalPages={result.totalPages}
        hrefFor={(page) => pageHref(LIST_PATH, params, page)}
      />
      <LaterCategoryLinks
        path={LIST_PATH}
        label="イベント"
        current={query.categories}
        load={() => categoriesWithRecords(Promise.resolve(categories), async (c) => (await searchEvents(parseEventQuery({ category: c.slug }), now, 1)).total > 0)}
      />
    </ResultsLayout>
  );
}
