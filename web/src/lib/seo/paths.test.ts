import { describe, expect, it } from "vitest";
import { SECTIONS } from "@/site/sections";
import { isImpossiblePath } from "./paths";

describe("paths that can never exist are answered with a real 404", () => {
  it("lets through every page that has a fixed name beside the details, such as the list of parks, but nothing below it", () => {
    const routes = Object.keys(import.meta.glob("../../app/**/{events,facilities,spots,workspaces}/*/page.tsx"));
    const fixed = routes.map((file) => file.replace(/^.*\(site\)|\/page\.tsx$/g, "")).filter((path) => !path.includes("["));
    expect(fixed).toContain("/spots/map");
    expect(fixed).toContain("/facilities/all");
    for (const path of fixed) expect(isImpossiblePath(path), path).toBe(false);
    expect(isImpossiblePath("/spots/map/x")).toBe(true);
    expect(isImpossiblePath("/events/map")).toBe(true);
    expect(isImpossiblePath("/facilities/all/x")).toBe(true);
    expect(isImpossiblePath("/facilities/all/opengraph-image")).toBe(true);
    expect(isImpossiblePath("/spots/all")).toBe(true);
    expect(isImpossiblePath("/facilities/map")).toBe(true);
  });

  it("rejects detail ids that are not ten lowercase hex characters", () => {
    expect(isImpossiblePath("/facilities/doesnotexist")).toBe(true);
    expect(isImpossiblePath("/events/ABCDEF1234")).toBe(true);
    expect(isImpossiblePath("/spots/a272fb76a7/extra")).toBe(true);
  });

  it("lets well-formed detail ids through, even when the record may be gone", () => {
    expect(isImpossiblePath("/facilities/a272fb76a7")).toBe(false);
    expect(isImpossiblePath("/events/0123456789")).toBe(false);
  });

  it("lets the share images generated for a detail page through", () => {
    expect(isImpossiblePath("/facilities/a272fb76a7/opengraph-image-b3udfe")).toBe(false);
    expect(isImpossiblePath("/events/0123456789/twitter-image-1kzqac")).toBe(false);
    expect(isImpossiblePath("/spots/a272fb76a7/opengraph-image")).toBe(false);
    expect(isImpossiblePath("/spots/a272fb76a7/opengraph-image-b3udfe/card")).toBe(false);
    expect(isImpossiblePath("/events/a272fb76a7/opengraph-image-b3udfe/0a1b2c3d")).toBe(false);
  });

  it("still rejects other paths under a detail page, and share images under a malformed id", () => {
    expect(isImpossiblePath("/facilities/a272fb76a7/photos")).toBe(true);
    expect(isImpossiblePath("/facilities/doesnotexist/opengraph-image-b3udfe")).toBe(true);
    expect(isImpossiblePath("/facilities/a272fb76a7/opengraph-image-b3udfe/x")).toBe(true);
    expect(isImpossiblePath("/facilities/a272fb76a7/opengraph-image-b3udfe/0a1b2c3d4")).toBe(true);
    expect(isImpossiblePath("/facilities/a272fb76a7/opengraph-image-b3udfe/0a1b2c3d/x")).toBe(true);
    expect(isImpossiblePath("/facilities/a272fb76a7~any/opengraph-image-b3udfe/card")).toBe(true);
    expect(isImpossiblePath("/facilities/a272fb76a7/opengraph-image-b3udfe/card/x")).toBe(true);
    expect(isImpossiblePath("/facilities/a272fb76a7/photos/card")).toBe(true);
  });

  it("rejects region pages for kinds that have no list", () => {
    expect(isImpossiblePath("/areas/yokohama-naka/cafes")).toBe(true);
    expect(isImpossiblePath("/areas/yokohama-naka/seasons")).toBe(true);
    expect(isImpossiblePath("/areas/yokohama-naka/events/kids/more")).toBe(true);
    expect(isImpossiblePath("/areas/Yokohama")).toBe(true);
  });

  it("lets region pages and list pages through", () => {
    expect(isImpossiblePath("/areas/yokohama-naka")).toBe(false);
    expect(isImpossiblePath("/areas/yokohama-naka/facilities/library")).toBe(false);
    for (const section of Object.keys(SECTIONS)) {
      expect(isImpossiblePath(`/${section}`), section).toBe(false);
      expect(isImpossiblePath(`/areas/yokohama-naka/${section}`), section).toBe(false);
      expect(isImpossiblePath(`/${section}/doesnotexist`), section).toBe(true);
    }
    expect(isImpossiblePath("/admin/entities/a272fb76a7")).toBe(false);
  });
});
