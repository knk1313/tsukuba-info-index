import { describe, expect, it } from "vitest";
import { DETAIL_PAGES_CHANGED_ON, REGION_SUMMARIES_CHANGED_ON } from "@/site/changed-on";
import { detailLastmod } from "./lastmod";

const NOW = new Date("2027-02-01T12:00:00+09:00");

describe("the date a detail page last changed, as told to search engines", () => {
  it("is the moment the record changed, when that came after the last change of the page itself", () => {
    expect(detailLastmod("facility", "2027-01-15T05:03:00+00:00", NOW)).toBe("2027-01-15T05:03:00+00:00");
  });

  it("is the day the page itself changed, when the record has not changed since", () => {
    expect(detailLastmod("facility", "2026-12-10T05:03:00+00:00", NOW)).toBe(DETAIL_PAGES_CHANGED_ON.facility);
    expect(detailLastmod("event", "2026-12-10T05:03:00+00:00", NOW)).toBe(DETAIL_PAGES_CHANGED_ON.event);
  });

  it("is the day alone when both changed on the same day in Japan, since the record is read at five in the morning and the release came at an hour that is not kept", () => {
    expect(detailLastmod("spot", `${DETAIL_PAGES_CHANGED_ON.spot}T05:10:00+09:00`, NOW)).toBe(DETAIL_PAGES_CHANGED_ON.spot);
    expect(detailLastmod("spot", "2026-12-28T20:10:00+00:00", NOW)).toBe("2026-12-29");
  });

  it("is left out when the record's own date is unknown, even though the page's day is known, since the later of the two cannot be told", () => {
    expect(detailLastmod("facility", undefined, NOW)).toBeUndefined();
  });

  it("does not use the page's day before that day has come, so a release that goes out early never gives a date in the future", () => {
    expect(detailLastmod("workspace", "2026-12-10T05:03:00+00:00", new Date("2026-12-28T23:59:00+09:00"))).toBe("2026-12-10T05:03:00+00:00");
    expect(detailLastmod("workspace", "2026-12-10T05:03:00+00:00", new Date("2026-12-29T00:01:00+09:00"))).toBe("2026-12-29");
  });

  it("keeps the page's day apart for each kind: the map, the amenity tiles and the opening hours chart reached places on December 29, while event pages last changed on the 28th", () => {
    expect(DETAIL_PAGES_CHANGED_ON).toEqual({ event: "2026-12-28", facility: "2026-12-29", spot: "2026-12-29", workspace: "2026-12-29" });
  });
});

describe("the date the summary of a city or an area last changed, as told to search engines", () => {
  it("is the last day on which every summary changed: on December 29 their events became rows sorted by date. The new titles of the 30th reached only the six cities without a park, so they do not move it", () => {
    expect(REGION_SUMMARIES_CHANGED_ON).toBe("2026-12-29");
  });
});
