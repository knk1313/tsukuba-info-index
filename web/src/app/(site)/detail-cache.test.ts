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

describe("detail pages", () => {
  it("keeps the detail and its metadata in cached scopes tagged as public data, so visits close together read the database once", () => {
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

  it("waits for the visit before it makes a place page or its title, so that the host has no finished page to keep: on 2027-01-02 it still gave out pages made the day before, long past the hour of PUBLIC_CACHE_LIFE, to every visit for minutes. Each visit costs one render, which is the price; the event page is a copy from another repository, which decides this for it", () => {
    expect(section(places, "export async function placeDetailMetadata", "\n}\n")).toMatch(/\{\n  await connection\(\);\n  const \{ id \} = await params;/);
    expect(section(places, "async function PlaceDetail(", "\n}\n")).toMatch(/\{\n  await connection\(\);\n  const \{ id \} = await params;/);
  });

  it("does not wait inside the cached scopes, where the time of a visit is not known", () => {
    for (const name of ["async function CachedPlaceDetail", "async function cachedPlaceMetadata"]) expect(section(places, name, "\n}\n"), name).not.toContain("connection()");
  });

  it("names the ids to build in every detail page, and leaves the other ids to the visits", () => {
    expect(Object.keys(DETAILS).toSorted()).toEqual(Object.keys(SECTIONS).map((section) => `./${section}/[id]/page.tsx`).toSorted());
    for (const [path, page] of Object.entries(DETAILS)) expect(page, path).toContain("export async function generateStaticParams()");
  });

  it("makes no workspace page at build time, so the first visitor after a quiet hour does not get the page as it was on the day of the last release; the event, facility and park pages are copies from another repository and change there", () => {
    expect(DETAILS["./workspaces/[id]/page.tsx"]).toMatch(/export async function generateStaticParams\(\) \{\n  return noneBuiltAhead\(\);\n\}/);
  });
});
