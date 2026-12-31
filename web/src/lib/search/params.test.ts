import { describe, expect, it } from "vitest";
import { hasConditions, pageHref, parseEventQuery, parsePlaceQuery } from "./params";

describe("event query parameters", () => {
  it("reads every supported condition", () => {
    expect(
      parseEventQuery({ q: " 祭り ", city: ["yokohama-naka", "kawasaki-nakahara"], category: "kids", date: "weekend", fee: "free", sort: "new", page: "3" }),
    ).toEqual({ q: "祭り", cities: ["yokohama-naka", "kawasaki-nakahara"], categories: ["kids"], date: "weekend", fee: "free", sort: "new", page: 3 });
  });

  it("falls back to defaults for unknown or malformed values instead of failing", () => {
    expect(parseEventQuery({ city: ["<script>", "yokohama-naka", "yokohama-naka"], date: "yesterday", fee: "x", sort: "x", page: "-2" })).toEqual({
      q: null,
      cities: ["yokohama-naka"],
      categories: [],
      date: null,
      fee: null,
      sort: "date",
      page: 1,
    });
  });

  it("caps a keyword at 100 characters", () => {
    expect(parseEventQuery({ q: "あ".repeat(150) }).q).toHaveLength(100);
  });
});

describe("place query parameters", () => {
  it("filters places by play equipment and by a sandbox", () => {
    expect(parsePlaceQuery({ amenity: ["playground", "sandbox"] }).amenities).toEqual(["playground", "sandbox"]);
  });

  it("keeps only known amenities", () => {
    expect(parsePlaceQuery({ amenity: ["wifi", "sauna", "power"] }).amenities).toEqual(["wifi", "power"]);
  });
});

describe("page links", () => {
  it("keeps the conditions, drops page 1 and replaces the page number", () => {
    expect(pageHref("/events", { city: "yokohama-naka", page: "4" }, 1)).toBe("/events?city=yokohama-naka");
    expect(pageHref("/events", { city: "yokohama-naka", page: "4" }, 2)).toBe("/events?city=yokohama-naka&page=2");
  });

  it("treats a page number alone as no search condition", () => {
    expect(hasConditions({ page: "2" })).toBe(false);
    expect(hasConditions({ fee: "free" })).toBe(true);
  });
});
