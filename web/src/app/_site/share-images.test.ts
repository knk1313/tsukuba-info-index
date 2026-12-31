import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EntityDetail } from "@/lib/search/repository";
import { ANY_VERSION, isImpossiblePath } from "@/lib/seo/paths";
import source from "./share-images.ts?raw";

const getEntity = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/lib/search/repository", () => ({ getEntity }));
const { shareImages } = await import("./share-images");

const ID = "0123456789";
const entity = (event: Partial<NonNullable<EntityDetail["event"]>> = {}, over: Partial<EntityDetail> = {}) => ({
  public_id: ID, kind: "event", status: "published", name: "冬の星空観察会", summary: null, city: { slug: "yokohama-naka", name: "横浜市中区" }, category: null,
  areas: [], sources: [], last_verified_at: null, last_fetched_at: null, place: null,
  event: {
    event_status: "scheduled", venue_name: "中央公園", address: null, is_free: true, fee_text: null, audiences: [], official_url: null, application_url: null,
    place_public_id: null, place_kind: null, occurrences: [{ starts_on: "2099-01-09", ends_on: "2099-01-09", start_time: "10:00:00", end_time: null }], ...event,
  },
  ...over,
});
const idOf = async (value: unknown) => {
  getEntity.mockResolvedValue(value);
  const images = await shareImages("event", ID);
  expect(images).toHaveLength(1);
  return images[0].id;
};

beforeEach(() => getEntity.mockReset());

describe("the address of a share image", () => {
  it("changes when what the picture shows changes, such as the date, a cancellation or the name, so LINE and X fetch the new one", async () => {
    const ids = [
      await idOf(entity()),
      await idOf(entity({ occurrences: [{ starts_on: "2099-01-10", ends_on: "2099-01-10", start_time: "10:00:00", end_time: null }] })),
      await idOf(entity({ event_status: "cancelled" })),
      await idOf(entity({}, { name: "春の星空観察会" })),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("stays the same when only something the picture does not show changes, so it is not fetched again for nothing", async () => {
    expect(await idOf(entity({ official_url: "https://example.com/" }, { last_verified_at: "2099-01-01T00:00:00Z" }))).toBe(await idOf(entity()));
  });

  it("is one the proxy lets through, and card for a page whose picture is the shared one", async () => {
    expect(isImpossiblePath(`/events/${ID}/opengraph-image-b3udfe/${await idOf(entity())}`)).toBe(false);
    expect(await idOf(null)).toBe("card");
  });

  it("reads the record once for a page, for the text and the id together", async () => {
    await idOf(entity());
    expect(getEntity).toHaveBeenCalledTimes(1);
  });

  it("is accepted by the image route whatever version was asked for, without reading the record to compare", async () => {
    expect((await shareImages("event", `${ID}${ANY_VERSION}`)).map(({ id }) => id)).toEqual(["card"]);
    expect(getEntity).not.toHaveBeenCalled();
  });

  it("keeps the drawn picture by its contents, not by the page, so a picture drawn before a change is not served for an hour after it", () => {
    expect(source).toMatch(/async function shareImageBytes\(card: ShareCard \| null\)/);
  });
});
