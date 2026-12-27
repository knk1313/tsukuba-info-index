import { describe, expect, it } from "vitest";
import eventPage from "../(site)/events/[id]/page.tsx?raw";
import placePages from "./PlacePages.tsx?raw";
import { sourcesFirst } from "./detail-order";

describe("where the sources stand on a detail page", () => {
  it("puts them right after the facts when the page has no button to an official or application page, since the source is then the only way to check further", () => {
    expect(sourcesFirst(null, undefined)).toBe(true);
    expect(sourcesFirst("javascript:alert(1)")).toBe(true);
  });

  it("keeps them at the end when there is such a button", () => {
    expect(sourcesFirst("https://example.com")).toBe(false);
    expect(sourcesFirst(null, "https://example.com/apply")).toBe(false);
  });

  it("draws them once either way, on events and on places", () => {
    for (const page of [eventPage, placePages]) {
      expect(page).toContain("{leadWithSources && sources}");
      expect(page).toContain("{!leadWithSources && sources}");
      expect(page.match(/<SourceAttribution/g)).toHaveLength(1);
    }
  });

  it("gives an event without a date no status badge, rather than one that says 不明, but still says when it is cancelled or moved", () => {
    expect(eventPage).toContain('status={status === "unknown" ? null : EVENT_STATUS_BADGES[status]}');
  });
});
