import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PLACE_AMENITIES, PlaceCard, amenityLabel, type PlaceSummary } from ".";
import css from "./PlaceCard.css?raw";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

const place: PlaceSummary = {
  id: "p1",
  name: "中央図書館 学習室",
  href: "/places/p1",
  category: "作業場所",
  municipality: "浜松市",
  area: "中央区",
  address: "静岡県浜松市中央区松城町214-21",
  hoursSummary: "9:30〜19:00（月曜休館）",
  feeSummary: "無料",
  amenities: [
    { key: "wifi", value: "yes" },
    { key: "power", value: "no" },
    { key: "parking", value: "unknown" },
    { key: "food", value: null },
  ],
};

const amenityItems = (markup: string) => markup.match(/<li class="bu-place__amenity[^"]*"[^>]*>.*?<\/li>/g) ?? [];

describe("PlaceCard", () => {
  it("links the name to the place page with a plain anchor", () => {
    expect(html(<PlaceCard place={place} />)).toContain('<h3 class="bu-place__title"><a href="/places/p1">中央図書館 学習室</a></h3>');
  });

  it("shows the category, the area, the address, the hours and the fee in the list layout", () => {
    const markup = html(<PlaceCard place={place} />);
    expect(markup).toContain('class="bu-place__category">作業場所<');
    expect(markup).toContain(">浜松市 中央区<");
    expect(markup).toContain(">静岡県浜松市中央区松城町214-21<");
    expect(markup).toContain(">9:30〜19:00（月曜休館）<");
    expect(markup).toMatch(/<span class="bu-place__sr">料金<\/span><\/dt><dd>無料</);
  });

  it("gives every amenity a wording for each of yes, no and unknown, and no two of them alike", () => {
    for (const key of PLACE_AMENITIES) {
      const words = (["yes", "no", "unknown"] as const).map((value) => amenityLabel(key, value));
      expect(new Set(words).size, key).toBe(3);
    }
  });

  it("tells no and unknown apart by text, class and mark, not by color alone", () => {
    const items = amenityItems(html(<PlaceCard place={place} />));
    expect(items[1]).toContain("is-no");
    expect(items[1]).toContain(">電源なし<");
    expect(items[1]).toContain("bu-place__slash");
    expect(items[2]).toContain("is-unknown");
    expect(items[2]).toContain(">駐車場不明<");
    expect(items[2]).toContain('<span class="bu-place__unknown" aria-hidden="true">?</span>');
    expect(items[2]).not.toContain("bu-place__slash");
  });

  it("treats a null amenity value as unknown instead of guessing yes or no", () => {
    expect(amenityItems(html(<PlaceCard place={place} />))[3]).toMatch(/is-unknown.*>飲食不明</);
  });

  it("shows only the amenities the data lists, in the order given", () => {
    const items = amenityItems(html(<PlaceCard place={place} />));
    expect(items).toHaveLength(4);
    expect(items[0]).toContain(">Wi-Fi<");
  });

  it("says 不明 for a missing address, hours or fee", () => {
    const markup = html(<PlaceCard place={{ ...place, address: null, hoursSummary: null, feeSummary: undefined }} />);
    expect(markup).toContain(">住所不明<");
    expect(markup).toContain(">営業時間不明<");
    expect(markup).toContain(">料金不明<");
  });

  it("leaves out the category, the area and the amenity list when the data has none", () => {
    const markup = html(<PlaceCard place={{ ...place, category: null, municipality: null, area: null, amenities: [] }} />);
    expect(markup).not.toContain("bu-place__category");
    expect(markup).not.toContain("bu-place__area");
    expect(markup).not.toContain("bu-place__amenities");
  });

  it("shows whichever of the municipality and the area is known", () => {
    expect(html(<PlaceCard place={{ ...place, area: null }} />)).toContain('class="bu-place__area">浜松市<');
  });

  it("keeps the name, the area, the hours and icon-only amenities in the compact layout", () => {
    const markup = html(<PlaceCard place={place} layout="compact" />);
    expect(markup).toContain(">9:30〜19:00（月曜休館）<");
    expect(markup).not.toContain("松城町");
    expect(markup).not.toContain(">無料<");
    expect(markup).toContain("bu-place__amenities--icons");
  });

  it("keeps each amenity's wording for screen readers and as a tooltip when only icons show", () => {
    const items = amenityItems(html(<PlaceCard place={place} layout="compact" />));
    expect(items[1]).toContain('title="電源なし"');
    expect(items[1]).toContain('<span class="bu-place__sr">電源なし</span>');
  });

  it("labels the amenity list for screen readers", () => {
    expect(html(<PlaceCard place={place} />)).toContain('<ul class="bu-place__amenities" aria-label="設備">');
  });

  it("renders a footer slot for a small source line", () => {
    expect(html(<PlaceCard place={place} footer={<p>出典</p>} />)).toContain('<div class="bu-place__footer"><p>出典</p></div>');
  });
});

describe("PlaceCard keeps the same size whatever the content", () => {
  const rule = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
  };
  const sparse: PlaceSummary = { id: "p", name: "名称", href: "/p" };

  it("renders the same rows for a sparse place as for a full one in each layout, apart from the amenity row", () => {
    const rows = (markup: string) => markup.match(/class="bu-place__(top|title|meta|row|footer)"/g);
    for (const layout of ["list", "compact"] as const) {
      expect(rows(html(<PlaceCard place={sparse} layout={layout} />)), layout).toEqual(rows(html(<PlaceCard place={place} layout={layout} />)));
    }
  });

  it("reserves the category row even when it is empty", () => {
    expect(html(<PlaceCard place={sparse} />)).toContain('<div class="bu-place__top"></div>');
    expect(rule(".bu-place__top")).toContain("min-height: 18px");
  });

  it("does not render the amenity row when the place has no amenities, in either layout", () => {
    for (const layout of ["list", "compact"] as const) {
      expect(html(<PlaceCard place={sparse} layout={layout} />), layout).not.toContain("bu-place__amenity-slot");
      expect(html(<PlaceCard place={{ ...sparse, amenities: [] }} layout={layout} />), layout).not.toContain("bu-place__amenity-slot");
    }
  });

  it("renders the amenity row when the place has at least one amenity, kept to one 26px line that never wraps or overflows", () => {
    const one: PlaceSummary = { ...sparse, amenities: [{ key: "wifi", value: "yes" }] };
    for (const layout of ["list", "compact"] as const) {
      expect(html(<PlaceCard place={one} layout={layout} />), layout).toContain('<div class="bu-place__amenity-slot"><ul class="bu-place__amenities');
    }
    expect(rule(".bu-place__amenity-slot")).toContain("height: 26px");
    expect(rule(".bu-place__amenity-slot")).toContain("overflow: hidden");
    expect(rule(".bu-place__amenities")).toContain("flex-wrap: nowrap");
  });

  it("accepts that rows below the name stop lining up across a grid row when one card has amenities and the next has none, since most places list none and phones show one card per row", () => {
    expect(html(<PlaceCard place={sparse} />)).not.toContain("bu-place__amenity-slot");
    expect(rule(".bu-place")).toContain("height: 100%");
  });

  it("takes only the height of the lines a name actually uses, and clamps longer names to two", () => {
    expect(rule(".bu-place__title")).not.toContain("min-height");
    expect(rule(".bu-place__title")).toContain("-webkit-line-clamp: 2");
  });

  it("accepts that rows below the name stop lining up across a grid row when a one-line name sits next to a two-line one, while the cards themselves stay the same height", () => {
    expect(rule(".bu-place__title")).not.toContain("min-height");
    expect(rule(".bu-place")).toContain("height: 100%");
  });

  it("keeps each meta line to one line and cuts the rest with an ellipsis, leaving the full text in the markup", () => {
    const dd = rule(".bu-place__row dd");
    expect(dd).toContain("white-space: nowrap");
    expect(dd).toContain("text-overflow: ellipsis");
    expect(html(<PlaceCard place={{ ...place, address: "長い住所".repeat(10) }} />)).toContain("長い住所".repeat(10));
  });

  it("stretches to the height of its grid row and pins the footer to the bottom, so cards side by side line up", () => {
    expect(rule(".bu-place")).toContain("height: 100%");
    expect(rule(".bu-place__footer")).toContain("margin-top: auto");
  });
});
