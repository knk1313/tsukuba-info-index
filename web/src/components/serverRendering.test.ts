import { describe, expect, it } from "vitest";
import adminNav from "./AdminNav.tsx?raw";
import alert from "./Alert.tsx?raw";
import dataTable from "./DataTable.tsx?raw";
import formField from "./FormField.tsx?raw";
import provenanceBadge from "./ProvenanceBadge.tsx?raw";
import reviewComparison from "./ReviewComparison.tsx?raw";
import revisionTimeline from "./RevisionTimeline.tsx?raw";
import triStateField from "./TriStateField.tsx?raw";
import entityHeader from "./EntityHeader.tsx?raw";
import eventCard from "./EventCard.tsx?raw";
import filterPanel from "./FilterPanel.tsx?raw";
import format from "./format.ts?raw";
import navDisclosure from "./NavDisclosure.tsx?raw";
import navMenu from "./NavMenu.tsx?raw";
import pagination from "./Pagination.tsx?raw";
import amenity from "./Amenity.tsx?raw";
import amenities from "./amenities.ts?raw";
import placeCard from "./PlaceCard.tsx?raw";
import shortcutLinks from "./ShortcutLinks.tsx?raw";
import sortSelect from "./SortSelect.tsx?raw";
import sourceAttribution from "./SourceAttribution.tsx?raw";
import statusBadge from "./StatusBadge.tsx?raw";
import url from "./url.ts?raw";

const sources: Record<string, string> = {
  AdminNav: adminNav,
  Alert: alert,
  DataTable: dataTable,
  FormField: formField,
  ProvenanceBadge: provenanceBadge,
  ReviewComparison: reviewComparison,
  RevisionTimeline: revisionTimeline,
  TriStateField: triStateField,
  EntityHeader: entityHeader,
  EventCard: eventCard,
  FilterPanel: filterPanel,
  NavDisclosure: navDisclosure,
  NavMenu: navMenu,
  Pagination: pagination,
  Amenity: amenity,
  amenities,
  PlaceCard: placeCard,
  ShortcutLinks: shortcutLinks,
  SortSelect: sortSelect,
  SourceAttribution: sourceAttribution,
  StatusBadge: statusBadge,
  format,
  url,
};

describe("local information and admin components render the same on the server and in the browser", () => {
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
    expect(clients).toEqual(["FilterPanel", "NavDisclosure"]);
  });
});
