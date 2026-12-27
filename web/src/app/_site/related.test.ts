import { describe, expect, it } from "vitest";
import eventPage from "../(site)/events/[id]/page.tsx?raw";
import placePages from "./PlacePages.tsx?raw";
import { RELATED_CANDIDATES, RELATED_SHOWN, relatedRows } from "./related";

const rows = (count: number) => Array.from({ length: count }, (_, i) => ({ public_id: `p${i}` }));
const ids = (list: { public_id: string }[]) => list.map((row) => row.public_id);

describe("which other pages of the same group a detail page links to", () => {
  it("shows the six after the page itself, going back to the first after the last", () => {
    expect(ids(relatedRows(rows(20), "p3"))).toEqual(["p4", "p5", "p6", "p7", "p8", "p9"]);
    expect(ids(relatedRows(rows(20), "p17"))).toEqual(["p18", "p19", "p0", "p1", "p2", "p3"]);
  });

  it("gives every page of a group the same number of links, where linking to the first six names left all the others without one", () => {
    const group = rows(30);
    const linked = new Map<string, number>();
    for (const { public_id } of group) for (const id of ids(relatedRows(group, public_id))) linked.set(id, (linked.get(id) ?? 0) + 1);
    expect(linked.size).toBe(30);
    expect(new Set(linked.values())).toEqual(new Set([RELATED_SHOWN]));
  });

  it("shows each of the others once in a small group, and nothing for a page that is alone", () => {
    expect(ids(relatedRows(rows(4), "p2"))).toEqual(["p3", "p0", "p1"]);
    expect(relatedRows(rows(1), "p0")).toEqual([]);
    expect(relatedRows([], "p0")).toEqual([]);
  });

  it("shows the first six when the page is not among the candidates, as for an event that is over or a group larger than what one search returns", () => {
    expect(ids(relatedRows(rows(20), "gone"))).toEqual(["p0", "p1", "p2", "p3", "p4", "p5"]);
  });

  it("asks for as many as the search function returns at once, so the page finds itself among them", () => {
    expect(RELATED_CANDIDATES).toBe(100);
    for (const page of [eventPage, placePages]) {
      expect(page).toContain("RELATED_CANDIDATES");
      expect(page).toContain("relatedRows(");
    }
  });
});
