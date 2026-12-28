import { readFileSync, readdirSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AMENITY_AVAILABILITIES, AmenityName, AmenityTiles, PLACE_AMENITIES, amenityLabel, amenityLook, type PlaceAmenity } from ".";
import css from "./Amenity.css?raw";

const html = renderToStaticMarkup;
const tiles = (amenities: PlaceAmenity[]) => html(<AmenityTiles amenities={amenities} />);
const items = (markup: string) => markup.match(/<li .*?<\/li>/g) ?? [];
const rule = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
};

describe("the icon and the word of an amenity", () => {
  it("has an icon and a word of its own for every amenity in every state", () => {
    for (const value of AMENITY_AVAILABILITIES) {
      const drawn = PLACE_AMENITIES.map((key) => html(<AmenityName amenity={{ key, value }} size={14} />));
      for (const markup of drawn) expect(markup).toContain("<svg");
      expect(new Set(drawn).size).toBe(PLACE_AMENITIES.length);
    }
  });

  it("is drawn in one place only, so a list card, the park map and a detail page never disagree on an icon or a word", () => {
    const folders = ["src/components", "src/app/_site", "src/lib/parks"];
    const files = folders.flatMap((folder) => readdirSync(folder).filter((file) => /\.tsx?$/.test(file) && !file.includes(".test.")).map((file) => `${folder}/${file}`));
    const using = (word: RegExp) => files.filter((file) => word.test(readFileSync(file, "utf8")));
    expect(using(/\bSwingIcon\b/).sort()).toEqual(["src/components/Amenity.tsx", "src/components/icons.tsx"]);
    expect(using(/"砂場"/)).toEqual(["src/components/amenities.ts"]);
  });

  it("strikes the icon through when the amenity is missing, puts a question mark beside it when it is not known, and does neither when it is there", () => {
    const marks = (value: PlaceAmenity["value"]) => {
      const markup = html(<AmenityName amenity={{ key: "parking", value }} size={14} />);
      return [markup.includes("bu-amenity__slash"), markup.includes(">?<")];
    };
    expect(marks("yes")).toEqual([false, false]);
    expect(marks("no")).toEqual([true, false]);
    expect(marks("unknown")).toEqual([false, true]);
    expect(marks(null)).toEqual([false, true]);
  });

  it("draws 有料 like any stated fact and not like a missing amenity, since having to pay is not a lack", () => {
    expect(amenityLook({ key: "free", value: "no" })).toBe("yes");
    expect(html(<AmenityName amenity={{ key: "free", value: "no" }} size={14} />)).not.toContain("bu-amenity__slash");
    expect(amenityLook({ key: "parking", value: "no" })).toBe("no");
    expect(amenityLook({ key: "free", value: null })).toBe("unknown");
  });

  it("keeps the word for screen readers when only the icon shows, except that 有料 stays in sight, since a bare yen mark already stands for 無料 there", () => {
    const short = (amenity: PlaceAmenity) => html(<AmenityName amenity={amenity} size={14} iconOnly />);
    expect(short({ key: "parking", value: "no" })).toContain('<span class="bu-amenity__sr">駐車場なし</span>');
    expect(short({ key: "free", value: "yes" })).toContain('<span class="bu-amenity__sr">無料</span>');
    expect(short({ key: "free", value: "no" })).toContain("<span>有料</span>");
  });
});

describe("the amenity tiles of a detail page", () => {
  it("shows one tile per amenity, with the icon and the word, in the order given", () => {
    const shown = items(tiles([{ key: "playground", value: "yes" }, { key: "free", value: "yes" }, { key: "parking", value: "no" }]));
    expect(shown.map((item) => item.match(/<span>([^<]+)<\/span>/)?.[1])).toEqual(["遊具", "無料", "駐車場なし"]);
    for (const item of shown) expect(item).toContain("<svg");
  });

  it("tells a missing amenity from one that is there without relying on color: なし in the word, a line across the icon, and no tile behind it", () => {
    const [there, missing] = items(tiles([{ key: "power", value: "yes" }, { key: "parking", value: "no" }]));
    expect(there).toContain("is-yes");
    expect(missing).toContain("is-no");
    expect(missing).toContain("bu-amenity__slash");
    expect(missing).toContain(amenityLabel("parking", "no"));
    expect(rule(".bu-amenities__tile.is-yes")).toContain("background: ");
    expect(rule(".bu-amenities__tile")).not.toContain("background");
    expect(rule(".bu-amenities__tile.is-no")).not.toContain("background");
  });

  it("keeps the line across the icon in forced colors, where the browser drops its background and the gap around it, by drawing both in system colors", () => {
    const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
    expect(forced).toMatch(/\.bu-amenity__slash \{\s*outline: 1px solid Canvas;\s*background: CanvasText;/);
  });

  it("leaves out what is not known instead of drawing it as missing or writing 情報なし: most sources name only what a place has, so a row of 情報なし would hide the few facts that are known, and the site shows no row for a value it does not have", () => {
    const markup = tiles([{ key: "playground", value: "unknown" }, { key: "sandbox", value: null }, { key: "parking", value: "yes" }]);
    expect(items(markup)).toHaveLength(1);
    expect(markup).not.toMatch(/遊具|砂場|不明|情報なし/);
  });

  it("shows nothing at all when no amenity is known", () => {
    expect(tiles([])).toBe("");
    expect(tiles([{ key: "wifi", value: "unknown" }])).toBe("");
  });

  it("names the list for screen readers, with the fee in the name, since 無料 is not equipment", () => {
    expect(tiles([{ key: "free", value: "yes" }])).toContain('<ul class="bu-amenities" aria-label="設備と料金">');
  });

  it("separates tiles by their fill and not by a border", () => {
    expect(css).not.toMatch(/border(-color|-style|-width)?:/);
  });

  it("sizes the columns by the text size, so 駐車場なし stays on one line when the reader enlarges the text", () => {
    expect(rule(".bu-amenities")).toContain("grid-template-columns: repeat(auto-fill, minmax(5rem, 1fr))");
  });
});
