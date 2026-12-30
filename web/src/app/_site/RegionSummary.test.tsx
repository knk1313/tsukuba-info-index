import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { RegionSummaryPage, regionSummaryMetadata } from "./RegionPages";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {} }));

vi.mock("@/lib/search/repository", () => {
  const row = (kind: string, category_slug: string | null, count: number) => ({ kind, category_slug, category_name: category_slug, count });
  const event = row("event", "kids", 12);
  const library = row("facility", "library", 3);
  const study = row("workspace", "study-room", 1);
  const counts: Record<string, ReturnType<typeof row>[]> = {
    tsukuba: [event, library, row("spot", "park", 50), row("spot", "museum", 2), study],
    moriya: [event, library, row("spot", "park", 58), study],
    ami: [event, library, row("spot", "tourist", 1), row("spot", "museum", 1), study],
    toride: [event, library, study],
    tsukubamirai: [study],
    eventful: [event],
    joso: [library, study],
    uncategorized: [event, library, row("spot", null, 1)],
    "tsukuba-univ": [event, library, row("spot", "park", 4)],
  };
  const none = async () => ({ items: [], total: 0, page: 1, totalPages: 1 });
  return {
    listRegions: async () =>
      Object.keys(counts).map((slug) => ({ slug, name: slug, region_type: slug === "tsukuba-univ" ? "area" : "city", description: null })),
    regionCounts: async (slug: string) => counts[slug],
    featuredPlaces: async () => ({ facility: [], spot: [] }),
    searchEvents: none,
    searchPlaces: none,
  };
});

const params = (slug: string) => Promise.resolve({ slug });
const metadata = (slug: string) => regionSummaryMetadata(params(slug));

async function html(slug: string): Promise<string> {
  const suspense = (RegionSummaryPage({ params: params(slug) }) as ReactElement<{ children: ReactElement<{ children: ReactElement }> }>).props.children;
  const body = suspense.props.children as ReactElement<{ params: Promise<{ slug: string }> }, (props: { params: Promise<{ slug: string }> }) => Promise<ReactElement>>;
  const page = await body.type(body.props);
  if (!isValidElement(page)) throw new Error(`no page for ${slug}`);
  return renderToStaticMarkup(page);
}

const heading = async (slug: string) => /<h1[^>]*>([^<]*)<\/h1>/.exec(await html(slug))?.[1];
const sections = async (slug: string) => [...(await html(slug)).matchAll(/<h2>([^（<]*)（\d+件）/g)].map((m) => m[1]);

describe("what a region's page says it has", () => {
  it.each([
    ["tsukuba", "イベント・公共施設・公園"],
    ["moriya", "イベント・公共施設・公園"],
    ["ami", "イベント・公共施設・スポット"],
    ["toride", "イベント・公共施設"],
    ["tsukubamirai", "イベント・作業場所"],
    ["eventful", "イベント"],
  ])("names in the title and heading of %s only what the page has: %s, so nobody who looks for a park lands on a page without one", async (slug, topics) => {
    expect((await metadata(slug)).title).toBe(`${slug}の${topics} | つくばについて`);
    expect(await heading(slug)).toBe(`${slug}の${topics}`);
  });

  it("says スポット and not 公園 for a spot without a category, since nothing shows that it is a park", async () => {
    expect(await heading("uncategorized")).toBe("uncategorizedのイベント・公共施設・スポット");
  });

  it("always names イベント, even on a day without one, so the title does not change from day to day with the calendar", async () => {
    expect((await metadata("joso")).title).toBe("josoのイベント・公共施設 | つくばについて");
    expect(await heading("joso")).toBe("josoのイベント・公共施設");
  });

  it("keeps the city beside an area's name", async () => {
    expect(await heading("tsukuba-univ")).toBe("tsukuba-univ（つくば市）のイベント・公共施設・公園");
  });

  it.each([
    ["tsukuba", "tsukubaで開かれるイベントと、tsukubaの公共施設、公園、スポットを、"],
    ["moriya", "moriyaで開かれるイベントと、moriyaの公共施設、公園を、"],
    ["ami", "amiで開かれるイベントと、amiの公共施設、スポットを、"],
    ["toride", "torideで開かれるイベントと、torideの公共施設を、"],
    ["tsukubamirai", "tsukubamiraiで開かれるイベントと、tsukubamiraiの作業場所を、"],
    ["eventful", "eventfulで開かれるイベントを、"],
  ])("lists the same in the description of %s, where parks and other spots are told apart", async (slug, start) => {
    expect((await metadata(slug)).description).toBe(`${start}出典と最終確認日時つきでまとめています。`);
  });

  it("does not name the places to study and work beside facilities or spots, because they have a list of their own with the words people search for, and names them only where they are all there is", async () => {
    const { title, description } = await metadata("toride");
    expect(`${title}${description}`).not.toMatch(/作業場所|自習/);
  });
});

describe("the sections of a region's page", () => {
  it("leaves out a kind of place it has none of, since places rarely change from day to day as events do, and an empty box only pushes the next section down", async () => {
    expect(await sections("toride")).toEqual(["イベント", "公共施設", "作業場所"]);
    expect(await sections("tsukubamirai")).toEqual(["イベント", "作業場所"]);
    expect(await sections("tsukuba-univ")).toEqual(["イベント", "公共施設", "公園・スポット"]);
  });

  it("keeps every section where there is something of each kind", async () => {
    expect(await sections("tsukuba")).toEqual(["イベント", "公共施設", "公園・スポット", "作業場所"]);
  });

  it("keeps the events of a city that has none today, with a way to the events of the other cities, because the title promises them", async () => {
    expect(await sections("joso")).toEqual(["イベント", "公共施設", "作業場所"]);
    expect(await html("joso")).toContain('<a href="/events">ほかの地域のイベント</a>');
  });
});
