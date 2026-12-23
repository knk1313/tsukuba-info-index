import { describe, expect, it } from "vitest";
import search from "../(site)/search/page.tsx?raw";
import region from "./RegionPages.tsx?raw";

describe("workspaces on pages that show every kind", () => {
  it("shows the workspaces of a region on its summary, since they count toward the total of that page", () => {
    expect(region).toContain('searchPlaces("workspace", { ...parsePlaceQuery({}), ...scope }, SECTION_SIZE)');
    expect(region).toContain("summary: summaries[3], cards: workspaces.items");
  });

  it("finds workspaces by keyword in a section of their own", () => {
    expect(search).toContain('searchPlaces("workspace", placeQuery, SECTION_SIZE)');
    expect(search).toContain("作業場所（{workspaces.total}件）");
  });
});
