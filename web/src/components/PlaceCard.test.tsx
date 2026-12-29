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

  it("shows the distance in both layouts only when it is given", () => {
    for (const layout of ["list", "compact"] as const) {
      expect(html(<PlaceCard layout={layout} place={{ ...place, distance: "約300m" }} />)).toContain('class="bu-place__distance">約300m<');
      expect(html(<PlaceCard layout={layout} place={place} />)).not.toContain("bu-place__distance");
    }
  });

  it("never cuts off the distance: the area text gives way first", () => {
    expect(css).toMatch(/\.bu-place__distance \{[^}]*flex: none/);
    expect(css).toMatch(/\.bu-place__area \{[^}]*min-width: 0;[^}]*text-overflow: ellipsis/);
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
    expect(items[1]).toContain("bu-amenity__slash");
    expect(items[2]).toContain("is-unknown");
    expect(items[2]).toContain(">駐車場不明<");
    expect(items[2]).toContain('<span class="bu-amenity__unknown" aria-hidden="true">?</span>');
    expect(items[2]).not.toContain("bu-amenity__slash");
  });

  it("treats a null amenity value as unknown instead of guessing yes or no", () => {
    expect(amenityItems(html(<PlaceCard place={place} />))[3]).toMatch(/is-unknown.*>飲食不明</);
  });

  it("shows only the amenities the data lists, in the order given", () => {
    const items = amenityItems(html(<PlaceCard place={place} />));
    expect(items).toHaveLength(4);
    expect(items[0]).toContain(">Wi-Fi<");
  });

  it("leaves the row of a list card empty, without an icon or 不明, when the address, hours or fee is missing, as an empty dt and dd pair hidden from screen readers so the list stays valid HTML", () => {
    for (const layout of ["list"] as const) {
      const markup = html(<PlaceCard place={{ ...place, address: null, hoursSummary: null, feeSummary: undefined }} layout={layout} />);
      const rows = markup.match(/<div class="bu-place__row"[^>]*>.*?<\/div>/g) ?? [];
      expect(rows.length, layout).toBeGreaterThan(0);
      for (const row of rows) expect(row, layout).toBe('<div class="bu-place__row" aria-hidden="true"><dt></dt><dd></dd></div>');
      expect(markup, layout).not.toMatch(/住所不明|営業時間不明|料金不明/);
      expect(markup, layout).not.toContain("bu-place__sr\">住所");
      expect(markup, layout).not.toContain("bu-place__sr\">営業時間");
      expect(markup, layout).not.toContain("bu-place__sr\">料金");
    }
  });

  it("keeps the icon and the screen reader label on the rows that do have a value", () => {
    const markup = html(<PlaceCard place={{ ...place, address: null }} />);
    expect(markup).not.toContain("bu-place__sr\">住所");
    expect(markup).toContain('<span class="bu-place__sr">営業時間</span></dt><dd>9:30〜19:00（月曜休館）</dd>');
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

  it("keeps the name, the area, the address, the hours and icon-only amenities in the compact layout, but not the fee", () => {
    const markup = html(<PlaceCard place={place} layout="compact" />);
    expect(markup).toContain(">9:30〜19:00（月曜休館）<");
    expect(markup).toContain("松城町");
    expect(markup).not.toContain(">無料<");
    expect(markup).toContain("bu-place__amenities--icons");
  });

  it("keeps each amenity's wording for screen readers and as a tooltip when only icons show", () => {
    const items = amenityItems(html(<PlaceCard place={place} layout="compact" />));
    expect(items[1]).toContain('title="電源なし"');
    expect(items[1]).toContain('<span class="bu-amenity__sr">電源なし</span>');
  });

  it("labels the amenity list for screen readers", () => {
    expect(html(<PlaceCard place={place} />)).toContain('<ul class="bu-place__amenities" aria-label="設備">');
  });

  it("renders a footer slot for a small source line", () => {
    expect(html(<PlaceCard place={place} footer={<p>出典</p>} />)).toContain('<div class="bu-place__footer"><p>出典</p></div>');
  });
});

describe("PlaceCard in the list layout keeps the same size whatever the content", () => {
  const rule = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
  };
  const sparse: PlaceSummary = { id: "p", name: "名称", href: "/p" };

  it("leaves nothing blank in a compact card: no empty row, no empty amenity slot and no reserved second title line, since those cards are read one by one on a phone", () => {
    const markup = html(<PlaceCard place={sparse} layout="compact" />);
    expect(markup).not.toContain("bu-place__row");
    expect(markup).not.toContain("bu-place__meta");
    expect(markup).not.toContain("bu-place__amenity-slot");
    expect(rule(".bu-place--compact .bu-place__title")).toContain("min-height: 0");
  });

  it("closes the reserved gaps of list cards on a phone, where cards stand in one column and have no neighbour to line up with", () => {
    const phone = css.slice(css.indexOf("@media (max-width: 599px)"));
    expect(css).toContain("@media (max-width: 599px)");
    expect(phone).toMatch(/\.bu-place__row\[aria-hidden\],\s*\.bu-place__amenity-slot:empty \{\s*display: none/);
    expect(phone).toMatch(/\.bu-place__title \{\s*min-height: 0/);
  });

  it("renders the same rows for a sparse place as for a full one in the list layout", () => {
    const rows = (markup: string) => markup.match(/class="bu-place__(top|title|meta|row|amenity-slot|footer)"/g);
    for (const layout of ["list"] as const) {
      expect(rows(html(<PlaceCard place={sparse} layout={layout} />)), layout).toEqual(rows(html(<PlaceCard place={place} layout={layout} />)));
    }
  });

  it("reserves the category row and the amenity row even when they are empty", () => {
    const markup = html(<PlaceCard place={sparse} />);
    expect(markup).toContain('<div class="bu-place__top"></div>');
    expect(markup).toContain('<div class="bu-place__amenity-slot"></div>');
    expect(rule(".bu-place__top")).toContain("min-height: 18px");
    expect(rule(".bu-place__amenity-slot")).toContain("min-height: 26px");
  });

  it("wraps the amenities onto another line instead of cutting the last one in half; the card grows by that line, the grid row stretches its neighbours to match, and the amenities come last, so the rows above still line up", () => {
    expect(rule(".bu-place__amenities")).toContain("flex-wrap: wrap");
    expect(rule(".bu-place__amenity-slot")).not.toMatch(/overflow|[^-]height:/);
  });

  it("shows 有料 on a filled chip like the other facts, without a line through it", () => {
    const [item] = amenityItems(html(<PlaceCard place={{ ...place, amenities: [{ key: "free", value: "no" }] }} />));
    expect(item).toContain("is-yes");
    expect(item).toContain("<span>有料</span>");
    expect(item).not.toContain("slash");
  });

  it("reserves two lines for the name, plus the 8px of padding that keeps its focus ring whole, and clamps longer names to two", () => {
    expect(rule(".bu-place__title")).toContain("min-height: calc(1em * var(--leading-normal) * 2 + 8px)");
    expect(rule(".bu-place__title")).toContain("-webkit-line-clamp: 2");
  });

  it("keeps the same rows for a sparse list card as for a full one, giving an empty row the height of one line, so rows still line up in a grid", () => {
    const rows = (markup: string) => markup.match(/class="bu-place__row"/g)?.length;
    for (const layout of ["list"] as const) {
      expect(rows(html(<PlaceCard place={sparse} layout={layout} />)), layout).toBe(rows(html(<PlaceCard place={place} layout={layout} />)));
    }
    expect(rule(".bu-place__row")).toContain("min-height: calc(1em * var(--leading-normal) * 1)");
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
