import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { FilterPanel, Pagination, PlaceCard, SortSelect, SourceAttribution, hiddenFieldsFrom } from "@/components";
import { placeFilterGroups } from "../../_site/filters";
import { toPlaceSummary } from "@/lib/search/mappers";
import { PLACE_SORTS, pageHref, parsePlaceQuery, toSearchParams, type RawParams } from "@/lib/search/params";
import { listCategories, listCities, searchPlaces } from "@/lib/search/repository";
import { listMetadata } from "@/lib/seo/metadata";

export async function generateMetadata({ searchParams }: PageProps<"/facilities">): Promise<Metadata> {
  return listMetadata(
    LIST_PATH,
    await searchParams,
    "つくば周辺の公共施設を探す",
    "つくば市と周辺の図書館、公民館、体育館、文化施設を、市町村、種類、設備で探せます。出典と最終確認日時つきです。",
  );
}

const LIST_PATH = "/facilities";
const FILTER_NAMES = ["city", "category", "amenity"];

export default function FacilitiesPage({ searchParams }: PageProps<"/facilities">) {
  return (
    <main className="app__main">
      <h1 className="app__page-title">公共施設を探す</h1>
      <Suspense fallback={<p className="app__empty">施設を読み込んでいます</p>}>
        <FacilityResults searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function FacilityResults({ searchParams }: { searchParams: Promise<RawParams> }) {
  await connection();
  const params = await searchParams;
  const query = parsePlaceQuery(params);
  const now = new Date().toISOString();
  const [result, cities, categories] = await Promise.all([
    searchPlaces("facility", query),
    listCities(),
    listCategories("facility"),
  ]);
  const search = toSearchParams(params);
  return (
    <div className="app__events">
      <FilterPanel
        groups={placeFilterGroups(cities, categories)}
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
            options={PLACE_SORTS}
            value={query.sort}
            action={LIST_PATH}
            hiddenFields={hiddenFieldsFrom(search, ["sort", "page"])}
          />
        </div>
        {result.items.length === 0 ? (
          <p className="app__empty">
            条件に合う施設はありません。<Link href={LIST_PATH}>条件をクリア</Link>して探し直せます。
          </p>
        ) : (
          <div className="app__event-grid">
            {result.items.map((row) => (
              <PlaceCard
                key={row.public_id}
                place={toPlaceSummary(row, "facility")}
                headingLevel={2}
                footer={
                  <SourceAttribution
                    variant="inline"
                    sources={(row.source_names ?? []).map((name) => ({ name }))}
                    checkedAt={row.last_verified_at}
                    now={now}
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
