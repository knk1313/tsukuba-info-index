import { describe, expect, it } from "vitest";
import entityHeader from "./EntityHeader.tsx?raw";
import eventCard from "./EventCard.tsx?raw";
import filterPanel from "./FilterPanel.tsx?raw";
import format from "./format.ts?raw";
import pagination from "./Pagination.tsx?raw";
import placeCard from "./PlaceCard.tsx?raw";
import sortSelect from "./SortSelect.tsx?raw";
import sourceAttribution from "./SourceAttribution.tsx?raw";
import statusBadge from "./StatusBadge.tsx?raw";
import url from "./url.ts?raw";

const sources: Record<string, string> = {
  EntityHeader: entityHeader,
  EventCard: eventCard,
  FilterPanel: filterPanel,
  Pagination: pagination,
  PlaceCard: placeCard,
  SortSelect: sortSelect,
  SourceAttribution: sourceAttribution,
  StatusBadge: statusBadge,
  format,
  url,
};

describe("local information components render the same on the server and in the browser", () => {
  it("never touch window, document or localStorage", () => {
    for (const [name, source] of Object.entries(sources)) expect(source, name).not.toMatch(/\b(window|document|localStorage)\b/);
  });

  it("never read the clock or draw random numbers, and take now as a prop instead", () => {
    for (const [name, source] of Object.entries(sources)) {
      expect(source, name).not.toMatch(/Date\.now|new Date\(\)|Math\.random|performance\.now/);
    }
  });

  it("mark only the component that holds state as a client component", () => {
    const clients = Object.entries(sources)
      .filter(([, source]) => source.startsWith('"use client";'))
      .map(([name]) => name);
    expect(clients).toEqual(["FilterPanel"]);
  });
});
