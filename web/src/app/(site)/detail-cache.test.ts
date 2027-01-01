import { describe, expect, it } from "vitest";
import places from "../_site/PlacePages.tsx?raw";
import event from "./events/[id]/page.tsx?raw";
import { SECTIONS } from "@/site/sections";

const DETAILS = import.meta.glob<string>("./*/[[]id[]]/page.tsx", { query: "?raw", import: "default", eager: true });

function section(source: string, from: string, to: string): string {
  const start = source.indexOf(from);
  expect(start, from).toBeGreaterThan(-1);
  return source.slice(start, source.indexOf(to, start + from.length));
}

describe("detail pages served whole from the cache", () => {
  it("renders the detail and its metadata in cached scopes tagged as public data, so a finished page can be kept and sent as is", () => {
    for (const [source, names] of [
      [event, ["async function CachedEventDetail", "async function cachedEventMetadata"]],
      [places, ["async function CachedPlaceDetail", "async function cachedPlaceMetadata"]],
    ] as const) {
      for (const name of names) {
        const code = section(source, name, "\n}\n");
        expect(code, name).toContain('"use cache";');
        expect(code, name).toContain("cacheLife(PUBLIC_CACHE_LIFE);");
        expect(code, name).toContain("cacheTag(PUBLIC_DATA_TAG);");
      }
    }
  });

  it("does not wait for the request to start, which would make every visit render again", () => {
    expect(event).not.toContain("connection()");
    expect(section(places, "export async function placeDetailMetadata", "export function PlaceListPage") + section(places, "export function PlaceDetailPage", "\n}\n")).not.toContain("connection()");
    expect(section(places, "async function PlaceDetail(", "\n}\n")).not.toContain("connection()");
  });

  it("names the ids to build in every detail page, and renders the ids left out on their first visit", () => {
    expect(Object.keys(DETAILS).toSorted()).toEqual(Object.keys(SECTIONS).map((section) => `./${section}/[id]/page.tsx`).toSorted());
    for (const [path, page] of Object.entries(DETAILS)) expect(page, path).toContain("export async function generateStaticParams()");
  });

  it("makes no workspace page at build time, so the first visitor after a quiet hour does not get the page as it was on the day of the last release; the event, facility and park pages are copies from another repository and change there", () => {
    expect(DETAILS["./workspaces/[id]/page.tsx"]).toMatch(/export async function generateStaticParams\(\) \{\n  return noneBuiltAhead\(\);\n\}/);
  });
});
