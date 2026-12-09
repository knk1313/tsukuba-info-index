import { afterEach, describe, expect, it, vi } from "vitest";
import { absoluteUrl } from "./config";
import { breadcrumbJsonLd, eventJsonLd, placeJsonLd, serializeJsonLd } from "./jsonld";
import { detailMetadata, eventDescription, listMetadata, placeDescription } from "./metadata";

afterEach(() => vi.unstubAllEnvs());

describe("list metadata", () => {
  it("indexes an unfiltered list with a canonical URL of its own", () => {
    const meta = listMetadata("/events", {}, "イベントを探す", "説明");
    expect(meta.alternates?.canonical).toBe("/events");
    expect(meta.robots).toBeUndefined();
  });

  it("keeps page numbers in the canonical URL so later pages stay indexable", () => {
    const meta = listMetadata("/events", { page: "3" }, "イベントを探す", "説明");
    expect(meta.alternates?.canonical).toBe("/events?page=3");
    expect(meta.robots).toBeUndefined();
    expect(meta.title).toContain("3ページ目");
  });

  it("does not index filtered lists and points them to the plain list", () => {
    const meta = listMetadata("/events", { city: "tsukuba", page: "2" }, "イベントを探す", "説明");
    expect(meta.alternates?.canonical).toBe("/events");
    expect(meta.robots).toEqual({ index: false, follow: true });
  });

  it("treats empty query values as no condition", () => {
    expect(listMetadata("/events", { q: "" }, "イベントを探す", "説明").robots).toBeUndefined();
  });
});

describe("detail metadata", () => {
  it("stops indexing archived pages but keeps their links followable", () => {
    expect(detailMetadata("/events/a", "祭り", "説明", true).robots).toEqual({ index: false, follow: true });
    expect(detailMetadata("/events/a", "祭り", "説明", false).robots).toBeUndefined();
  });
});

describe("descriptions are built from facts only", () => {
  it("lists the date, place and fee of an event", () => {
    expect(eventDescription({ name: "冬祭り", city: "守谷市", dateText: "2026/12/20(日)", venue: "中央公民館", feeText: "無料" })).toBe(
      "守谷市で開かれる「冬祭り」の開催情報。日時：2026/12/20(日)。場所：中央公民館、守谷市。料金：無料。出典と最終確認日時を確かめられます。",
    );
  });

  it("skips unknown facts instead of writing placeholders", () => {
    expect(eventDescription({ name: "冬祭り", city: null, dateText: null, venue: null, feeText: null })).toBe(
      "つくば周辺で開かれる「冬祭り」の開催情報。出典と最終確認日時を確かめられます。",
    );
  });

  it("keeps place descriptions within 160 characters", () => {
    const text = placeDescription({ name: "図書館", city: "土浦市", category: "図書館", address: "あ".repeat(200), hours: null });
    expect(text.length).toBeLessThanOrEqual(160);
  });
});

describe("structured data", () => {
  it("builds absolute URLs from SITE_URL", () => {
    vi.stubEnv("SITE_URL", "https://example.org/");
    expect(absoluteUrl("/events")).toBe("https://example.org/events");
  });

  it("escapes < so a name cannot close the script tag", () => {
    expect(serializeJsonLd({ name: "</script><script>alert(1)</script>" })).not.toContain("</script>");
  });

  it("numbers breadcrumb items from one and uses the current page for the last item", () => {
    vi.stubEnv("SITE_URL", "https://example.org");
    const data = breadcrumbJsonLd([{ label: "ホーム", href: "/" }, { label: "祭り" }], "/events/a");
    expect(data.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "ホーム", item: "https://example.org/" },
      { "@type": "ListItem", position: 2, name: "祭り", item: "https://example.org/events/a" },
    ]);
  });

  it("omits Event data when the date or place is unknown, as search engines require both", () => {
    const base = {
      name: "祭り", path: "/events/a", startDate: "2026-12-20", endDate: null, eventStatus: "unknown",
      venueName: null, address: null, city: null, isFree: null, officialUrl: null,
    };
    expect(eventJsonLd(base)).toBeNull();
    expect(eventJsonLd({ ...base, startDate: null, city: "守谷市" })).toBeNull();
  });

  it("marks cancelled events and leaves out unknown fields", () => {
    const data = eventJsonLd({
      name: "祭り", path: "/events/a", startDate: "2026-12-20", endDate: null, eventStatus: "cancelled",
      venueName: "中央公民館", address: null, city: "守谷市", isFree: null, officialUrl: null,
    });
    expect(data?.eventStatus).toBe("https://schema.org/EventCancelled");
    expect(data).not.toHaveProperty("endDate");
    expect(data).not.toHaveProperty("isAccessibleForFree");
  });

  it("chooses the schema type from the category and falls back to Place", () => {
    const base = { name: "x", path: "/facilities/a", address: null, city: null, latitude: null, longitude: null, officialUrl: null };
    expect(placeJsonLd({ ...base, categorySlug: "library" })["@type"]).toBe("Library");
    expect(placeJsonLd({ ...base, categorySlug: "other" })["@type"]).toBe("Place");
    expect(placeJsonLd({ ...base, categorySlug: "library" })).not.toHaveProperty("geo");
  });
});

describe("share previews", () => {
  it("gives list and detail pages the site image and a large Twitter card", () => {
    for (const meta of [listMetadata("/events", {}, "イベント", "説明"), detailMetadata("/events/a", "祭り", "説明", false)]) {
      expect(meta.openGraph?.images).toEqual([{ url: "/og.png", width: 1200, height: 630, alt: "つくばについて" }]);
      expect(meta.twitter).toMatchObject({ card: "summary_large_image", images: ["/og.png"] });
    }
  });
});
