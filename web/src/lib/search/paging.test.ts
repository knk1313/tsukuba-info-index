import { describe, expect, it } from "vitest";
import { READ_SIZE, loadPage, readAll } from "./paging";

function table(total: number) {
  const calls: { limit: number; offset: number }[] = [];
  const read = async (limit: number, offset: number) => {
    calls.push({ limit, offset });
    return Array.from({ length: total }, (_, i) => ({ id: i + 1, total_count: total })).slice(offset, offset + limit);
  };
  return { calls, read };
}

describe("a page of a list", () => {
  it("reads only the asked page when it has rows, and counts the pages from the total each row carries", async () => {
    const { calls, read } = table(45);
    const page = await loadPage(2, 20, read);
    expect(page.items.map((row) => row.id)).toEqual(Array.from({ length: 20 }, (_, i) => i + 21));
    expect(page).toMatchObject({ total: 45, page: 2, totalPages: 3 });
    expect(calls).toEqual([{ limit: 20, offset: 20 }]);
  });

  it("shows the last page when the asked page is past the end, so a saved link still shows events after ended ones left the list", async () => {
    const { calls, read } = table(45);
    const page = await loadPage(9, 20, read);
    expect(page.items.map((row) => row.id)).toEqual([41, 42, 43, 44, 45]);
    expect(page).toMatchObject({ total: 45, page: 3, totalPages: 3 });
    expect(calls).toEqual([
      { limit: 20, offset: 160 },
      { limit: 1, offset: 0 },
      { limit: 20, offset: 40 },
    ]);
  });

  it("shows the full last page when the total is a multiple of the page size", async () => {
    const page = await loadPage(3, 20, table(40).read);
    expect(page.items).toHaveLength(20);
    expect(page).toMatchObject({ page: 2, totalPages: 2 });
  });

  it("says there is nothing, on page 1, when no row matches at all", async () => {
    const { calls, read } = table(0);
    expect(await loadPage(4, 20, read)).toEqual({ items: [], total: 0, page: 1, totalPages: 1 });
    expect(calls).toHaveLength(2);
    const first = table(0);
    expect(await loadPage(1, 20, first.read)).toEqual({ items: [], total: 0, page: 1, totalPages: 1 });
    expect(first.calls).toHaveLength(1);
  });
});

describe("every row of a read", () => {
  const read = (total: number, calls: [number, number][] = []) => async (from: number, to: number) => {
    calls.push([from, to]);
    return Array.from({ length: total }, (_, index) => index).slice(from, to + 1);
  };

  it("comes page after page until one is not full, in the order it was read", async () => {
    const calls: [number, number][] = [];
    expect(await readAll(read(2500, calls))).toEqual(Array.from({ length: 2500 }, (_, index) => index));
    expect(calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it("is one read when there is nothing, or less than a page", async () => {
    for (const total of [0, 999]) {
      const calls: [number, number][] = [];
      expect(await readAll(read(total, calls))).toHaveLength(total);
      expect(calls).toHaveLength(1);
    }
  });

  it("asks for no more rows at a time than the 1000 that Supabase answers unless its settings are changed, since a shorter answer is taken for the last page", () => {
    expect(READ_SIZE).toBe(1000);
  });
});
