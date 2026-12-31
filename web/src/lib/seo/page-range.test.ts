import type { Metadata } from "next";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SITE } from "@/site";
import { generateMetadata as eventListMetadata } from "../../app/(site)/events/page";
import { placeListMetadata } from "../../app/_site/PlacePages";
import { regionListMetadata } from "../../app/_site/RegionPages";
import { PLACE_KINDS } from "../places";
import type { RawParams } from "../search/params";

const TOTAL = 45;
const EMPTY_CATEGORY = "sports";
const searches = vi.hoisted(() => vi.fn());

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, io: async () => {} }));

vi.mock("@/lib/search/repository", () => {
  const search = (kind: string, query: { page: number; categories: string[] }) => {
    searches(kind, query);
    const total = query.categories.includes(EMPTY_CATEGORY) ? 0 : TOTAL;
    const totalPages = Math.max(1, Math.ceil(total / 20));
    return { items: [], total, page: Math.min(query.page, totalPages), totalPages };
  };
  return {
    listRegions: async () => [{ slug: "yokohama-naka", name: "横浜市中区", region_type: "city", description: null }],
    regionCounts: async () => [
      { kind: "event", category_slug: "kids", category_name: "子ども向け", count: TOTAL },
      { kind: "facility", category_slug: "library", category_name: "図書館", count: TOTAL },
    ],
    listCategories: async (kind: string) =>
      kind === "event"
        ? [
            { slug: "kids", name: "子ども向け" },
            { slug: EMPTY_CATEGORY, name: "スポーツ" },
          ]
        : [{ slug: "library", name: "図書館" }],
    searchEvents: async (query: { page: number; categories: string[] }) => search("event", query),
    searchPlaces: async (kind: string, query: { page: number; categories: string[] }) => search(kind, query),
  };
});

const events = (params: RawParams) =>
  eventListMetadata({ params: Promise.resolve({}), searchParams: Promise.resolve(params) } as Parameters<typeof eventListMetadata>[0]);
const facilities = (params: RawParams) => placeListMetadata(PLACE_KINDS.facility, Promise.resolve(params));
const region = (params: RawParams, kind = "facilities", category: string | undefined = "library") =>
  regionListMetadata(Promise.resolve({ slug: "yokohama-naka", kind, category }), Promise.resolve(params));

function whole(title: string, description: string, canonical: string, robots?: Metadata["robots"]): Metadata {
  const fullTitle = `${title} | ${SITE.name}`;
  return {
    title: fullTitle,
    description,
    alternates: { canonical },
    robots,
    openGraph: {
      title: fullTitle,
      description,
      url: canonical,
      siteName: SITE.name,
      locale: "ja_JP",
      type: "website",
      images: [{ url: "/og.png", width: 1200, height: 630, alt: SITE.name }],
    },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: ["/og.png"] },
  };
}

const EVENTS = `${SITE.around}のイベントを探す`;
const EVENTS_TEXT = `${SITE.covered}で開かれるイベントを、開催日、${SITE.regionWord}、種類、料金で探せます。出典と最終確認日時つきです。`;
const KIDS = `${SITE.around}の子ども向けのイベント`;
const KIDS_TEXT = `${SITE.covered}で開かれる子ども向けのイベント45件を、開催日、${SITE.regionWord}、料金で探せます。出典と最終確認日時つきです。`;
const LIBRARIES = "横浜市中区の図書館一覧";
const LIBRARIES_TEXT = "横浜市中区の図書館を45件まとめています。出典と最終確認日時つきで、公式サイトの情報を確かめられます。";
const HIDDEN = { index: false, follow: true };

beforeEach(() => searches.mockClear());

describe("the title and canonical URL of a page past the end of a list, which shows the last page", () => {
  it("name the last page on the whole list, so page=99 is not one more indexable copy of page 3", async () => {
    expect(await events({ page: "99" })).toEqual(whole(`${EVENTS}（3ページ目）`, EVENTS_TEXT, "/events?page=3"));
    const places = await facilities({ page: "99" });
    expect(places.alternates?.canonical).toBe("/facilities?page=3");
    expect(places.title).toContain("（3ページ目）");
  });

  it("name the last page of a list narrowed to one category, and keep the category", async () => {
    expect(await events({ category: "kids", page: "4" })).toEqual(whole(`${KIDS}（3ページ目）`, KIDS_TEXT, "/events?category=kids&page=3"));
    expect((await facilities({ category: "library", page: "77" })).alternates?.canonical).toBe("/facilities?category=library&page=3");
  });

  it("name the last page of a region's list, for events and for places, whatever the sort order", async () => {
    expect(await region({ page: "77" })).toEqual(whole(`${LIBRARIES}（3ページ目）`, LIBRARIES_TEXT, "/areas/yokohama-naka/facilities/library?page=3"));
    expect((await region({ page: "77", sort: "new" })).alternates?.canonical).toBe("/areas/yokohama-naka/facilities/library?page=3");
    expect((await region({ page: "77" }, "events", "kids")).alternates?.canonical).toBe("/areas/yokohama-naka/events/kids?page=3");
  });

  it("name no page at all when the list is empty, since what is shown is page 1", async () => {
    const meta = await events({ category: EMPTY_CATEGORY, page: "5" });
    expect(meta.alternates?.canonical).toBe(`/events?category=${EMPTY_CATEGORY}`);
    expect(meta.title).toBe(`${SITE.around}のスポーツのイベント | ${SITE.name}`);
    expect(meta.robots).toEqual(HIDDEN);
  });
});

describe("the metadata of every other list page, which stays as it was before pages past the end were corrected", () => {
  it.each<[RawParams, Metadata]>([
    [{}, whole(EVENTS, EVENTS_TEXT, "/events")],
    [{ page: "1" }, whole(EVENTS, EVENTS_TEXT, "/events")],
    [{ page: "2" }, whole(`${EVENTS}（2ページ目）`, EVENTS_TEXT, "/events?page=2")],
    [{ page: "3" }, whole(`${EVENTS}（3ページ目）`, EVENTS_TEXT, "/events?page=3")],
    [{ page: "3", utm_source: "x" }, whole(`${EVENTS}（3ページ目）`, EVENTS_TEXT, "/events?page=3")],
    [{ page: "0" }, whole(EVENTS, EVENTS_TEXT, "/events")],
    [{ page: "abc" }, whole(EVENTS, EVENTS_TEXT, "/events")],
    [{ page: "1001" }, whole(EVENTS, EVENTS_TEXT, "/events")],
    [{ category: "kids" }, whole(KIDS, KIDS_TEXT, "/events?category=kids")],
    [{ category: "kids", page: "2" }, whole(`${KIDS}（2ページ目）`, KIDS_TEXT, "/events?category=kids&page=2")],
    [{ sort: "new" }, whole(EVENTS, EVENTS_TEXT, "/events")],
    [{ sort: "new", page: "2" }, whole(EVENTS, EVENTS_TEXT, "/events")],
    [{ sort: "new", page: "99" }, whole(EVENTS, EVENTS_TEXT, "/events")],
    [{ city: "yokohama-naka" }, whole(EVENTS, EVENTS_TEXT, "/events", HIDDEN)],
    [{ city: "yokohama-naka", page: "2" }, whole(EVENTS, EVENTS_TEXT, "/events", HIDDEN)],
    [{ city: "yokohama-naka", page: "99" }, whole(EVENTS, EVENTS_TEXT, "/events", HIDDEN)],
  ])("is unchanged on /events for %j", async (params, expected) => {
    expect(await events(params)).toEqual(expected);
  });

  it.each<[RawParams, Metadata]>([
    [{}, whole(LIBRARIES, LIBRARIES_TEXT, "/areas/yokohama-naka/facilities/library")],
    [{ page: "2" }, whole(`${LIBRARIES}（2ページ目）`, LIBRARIES_TEXT, "/areas/yokohama-naka/facilities/library?page=2")],
    [{ page: "3", sort: "new" }, whole(`${LIBRARIES}（3ページ目）`, LIBRARIES_TEXT, "/areas/yokohama-naka/facilities/library?page=3")],
    [{ sort: "new" }, whole(LIBRARIES, LIBRARIES_TEXT, "/areas/yokohama-naka/facilities/library")],
  ])("is unchanged on a region's list for %j", async (params, expected) => {
    expect(await region(params)).toEqual(expected);
  });
});

describe("what finding the last page costs", () => {
  it("asks for no list on the first page, a sorted list or a filtered list, whose metadata names no page number", async () => {
    await region({});
    await region({ sort: "new" });
    for (const params of [{}, { page: "1" }, { page: "1001" }, { sort: "new", page: "9" }, { city: "yokohama-naka", page: "9" }]) {
      await events(params);
      await facilities(params);
    }
    expect(searches).not.toHaveBeenCalled();
  });

  it("asks once, for the very page the body shows, so that Next.js answers both from one cached query", async () => {
    await events({ page: "9" });
    await facilities({ page: "9" });
    await region({ page: "9", sort: "new" });
    const all = { q: null, categories: [], fee: null, page: 9 };
    expect(searches.mock.calls).toEqual([
      ["event", { ...all, cities: [], date: null, sort: "date" }],
      ["facility", { ...all, cities: [], amenities: [], sort: "name" }],
      ["facility", { ...all, cities: ["yokohama-naka"], areas: [], categories: ["library"], amenities: [], sort: "new" }],
    ]);
  });
});
