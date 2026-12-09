import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { EventCard, FilterPanel, Pagination, SortSelect, SourceAttribution, hiddenFieldsFrom } from "@/components";
import { eventFilterGroups } from "../../_site/filters";
import { toEventSummary } from "@/lib/search/mappers";
import { EVENT_SORTS, pageHref, parseEventQuery, toSearchParams, type RawParams } from "@/lib/search/params";
import { listCategories, listCities, searchEvents } from "@/lib/search/repository";
import { listMetadata } from "@/lib/seo/metadata";

export async function generateMetadata({ searchParams }: PageProps<"/events">): Promise<Metadata> {
  return listMetadata(
    LIST_PATH,
    await searchParams,
    "つくば周辺のイベントを探す",
    "つくば市と周辺の市町村で開かれるイベントを、開催日、市町村、種類、料金で探せます。出典と最終確認日時つきです。",
  );
}

const LIST_PATH = "/events";
const FILTER_NAMES = ["date", "city", "category", "fee"];

export default function EventsPage({ searchParams }: PageProps<"/events">) {
  return (
    <main className="app__main">
      <h1 className="app__page-title">イベントを探す</h1>
      <Suspense fallback={<p className="app__empty">イベントを読み込んでいます</p>}>
        <EventResults searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function EventResults({ searchParams }: { searchParams: Promise<RawParams> }) {
  await connection();
  const params = await searchParams;
  const query = parseEventQuery(params);
  const now = new Date();
  const [result, cities, categories] = await Promise.all([
    searchEvents(query, now),
    listCities(),
    listCategories("event"),
  ]);
  const search = toSearchParams(params);
  return (
    <div className="app__events">
      <FilterPanel
        groups={eventFilterGroups(cities, categories)}
        values={params}
        action={LIST_PATH}
        clearHref={LIST_PATH}
        hiddenFields={hiddenFieldsFrom(search, [...FILTER_NAMES, "page"])}
      />
      <div className="app__events-main">
        <div className="app__events-bar">
          <span>
            {query.q ? `「${query.q}」で ` : ""}
            {result.total}件
          </span>
          <SortSelect
            options={EVENT_SORTS}
            value={query.sort}
            action={LIST_PATH}
            hiddenFields={hiddenFieldsFrom(search, ["sort", "page"])}
          />
        </div>
        {result.items.length === 0 ? (
          <p className="app__empty">
            条件に合うイベントはありません。<Link href={LIST_PATH}>条件をクリア</Link>して探し直せます。
          </p>
        ) : (
          <div className="app__event-grid">
            {result.items.map((row) => (
              <EventCard
                key={row.public_id}
                event={toEventSummary(row)}
                now={now.toISOString()}
                headingLevel={2}
                footer={
                  <SourceAttribution
                    variant="inline"
                    sources={(row.source_names ?? []).map((name) => ({ name }))}
                    checkedAt={row.last_verified_at}
                    now={now.toISOString()}
                  />
                }
              />
            ))}
          </div>
        )}
        <Pagination
          page={result.page}
          totalPages={result.totalPages}
          hrefFor={(page) => pageHref(LIST_PATH, params, page)}
        />
      </div>
    </div>
  );
}
