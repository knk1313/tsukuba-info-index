import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DATA_TABLE_LAYOUTS, DataTable, type DataTableColumn } from ".";
import css from "./DataTable.css?raw";
import source from "./DataTable.tsx?raw";
import { mediaBlock, minifyCss, sameRulesAt, styleTags } from "./mediaBlock.testing";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

interface Row {
  id: string;
  name: string;
  city: string;
  updated: string;
}

const rows: Row[] = [
  { id: "p1", name: "中央図書館", city: "みなみ市", updated: "2026/12/8" },
  { id: "p2", name: "駅前ひろば", city: "みなみ市", updated: "2026/12/1" },
];

const columns: DataTableColumn<Row>[] = [
  { key: "name", header: "名称", cell: (r) => r.name, sortKey: "name", width: "40%" },
  { key: "city", header: "市町村", cell: (r) => r.city },
  { key: "updated", header: "更新日", cell: (r) => r.updated, sortKey: "updated", align: "end" },
];

const sortHref = (key: string, direction: "asc" | "desc") => `/settings/places?sort=${key}&dir=${direction}`;

const table = (extra: Partial<React.ComponentProps<typeof DataTable<Row>>> = {}) =>
  html(
    <DataTable
      caption="施設の一覧"
      columns={columns}
      rows={rows}
      rowKey={(r) => r.id}
      sort={{ key: "updated", direction: "desc" }}
      sortHref={sortHref}
      {...extra}
    />,
  );

describe("DataTable", () => {
  it("is a real table with a caption and column headers", () => {
    const markup = table();
    expect(markup).toContain('<caption class="bu-table__caption">施設の一覧</caption>');
    expect(markup.match(/<th scope="col"/g)).toHaveLength(3);
  });

  it("sorts with plain links, so sorting works without JavaScript and crawlers can follow it", () => {
    const markup = table();
    expect(markup).toContain('href="/settings/places?sort=name&amp;dir=asc"');
    expect(markup).not.toContain("<button");
  });

  it("marks the sorted column with aria-sort, other sortable columns with none, and leaves plain columns without it", () => {
    const heads = table().match(/<th [^>]*>/g)!;
    expect(heads[0]).toContain('aria-sort="none"');
    expect(heads[1]).not.toContain("aria-sort");
    expect(heads[2]).toContain('aria-sort="descending"');
  });

  it("links the sorted column to the opposite direction, and other columns to ascending first", () => {
    const markup = table();
    expect(markup).toContain('href="/settings/places?sort=updated&amp;dir=asc"');
    expect(table({ sort: { key: "updated", direction: "asc" } })).toContain('href="/settings/places?sort=updated&amp;dir=desc"');
  });

  it("tells screen readers what a sort link will do", () => {
    expect(table()).toContain('<span class="bu-table__sr">（昇順に並べ替える）</span>');
    expect(table({ sort: { key: "updated", direction: "asc" } })).toContain('<span class="bu-table__sr">（降順に並べ替える）</span>');
  });

  it("shows sortable headers as text when no sortHref is given", () => {
    const markup = table({ sortHref: undefined });
    expect(markup).not.toContain("<a ");
  });

  it("links the first cell of each row to its detail page when rowHref is given", () => {
    const markup = table({ rowHref: (r) => `/settings/places/${r.id}` });
    expect(markup).toContain('<a class="bu-table__rowlink" href="/settings/places/p1">中央図書館</a>');
    expect(markup.match(/bu-table__rowlink/g)).toHaveLength(2);
  });

  it("labels every cell with its column header, so the card layout can show it", () => {
    expect(table()).toContain('<td data-label="市町村">みなみ市</td>');
  });

  it("applies the column width and alignment", () => {
    const markup = table();
    expect(markup).toMatch(/<th scope="col"[^>]*style="width:40%"/);
    expect(markup).toContain('<td data-label="更新日" class="is-end">');
  });

  it("shows an empty message across all columns when there are no rows", () => {
    expect(table({ rows: [] })).toContain('<td class="bu-table__empty" colSpan="3">データがありません。</td>');
    expect(table({ rows: [], empty: "確認待ちはありません。" })).toContain(">確認待ちはありません。<");
  });

  it("offers an automatic layout plus fixed table and card layouts", () => {
    expect(DATA_TABLE_LAYOUTS).toEqual(["auto", "table", "cards"]);
    expect(table({ layout: "cards" })).toMatch(/^<div class="bu-table bu-table--cards">/);
  });

  it("stacks rows as cards on screens 640px wide or less in the auto layout, keeping the sort links", () => {
    expect(css).toMatch(/@media \(max-width: 640px\) \{[^@]*\.bu-table\.bu-table--bp-640 tbody tr \{/);
    expect(css).toMatch(/\.bu-table--cards td::before \{\s*content: attr\(data-label\);/);
    expect(css).toMatch(/\.bu-table--cards thead tr \{\s*display: flex;/);
  });

  it("left-aligns end-aligned columns in the card form too, outranking .bu-table .is-end, and keeps cell contents at their own width from the top of the row, where the label shares the first line", () => {
    const media = css.indexOf("@media (max-width: 640px)");
    const rule = (selectors: string, from: number) => {
      const start = css.indexOf(`${selectors} {`, from);
      expect(start, selectors).toBeGreaterThan(-1);
      return css.slice(start, css.indexOf("}", start));
    };
    for (const [selectors, from] of [
      [".bu-table--cards td,\n.bu-table--cards td.is-end", 0],
      [".bu-table.bu-table--bp-640 td,\n  .bu-table.bu-table--bp-640 td.is-end", media],
    ] as const) {
      const body = rule(selectors, from);
      expect(body).toContain("display: grid;");
      expect(body).toContain("text-align: start;");
      expect(body).toContain("justify-items: start;");
      expect(body).toContain("align-items: start;");
    }
  });

  it("is a server component, because it takes functions that cannot cross into a client component", () => {
    expect(source).not.toContain('"use client"');
  });
});

describe("DataTable breakpoint", () => {
  it("turns into cards at 640px when no breakpoint is given, from the style sheet alone, with no inline style", () => {
    const markup = table();
    expect(markup).toMatch(/^<div class="bu-table bu-table--auto bu-table--bp-640">/);
    expect(markup).not.toContain("<style");
    expect(css.match(/@media/g)).toHaveLength(1);
  });

  it("drops the row hover tint in the auto card form, so touching a card paints no gray box inside its rounded corners, while the wide table keeps it", () => {
    expect(mediaBlock(css, 640)).toMatch(/\.bu-table\.bu-table--bp-640 tbody tr:hover td \{\s*background: transparent;/);
    expect(css).toMatch(/\.bu-table tbody tr:hover td \{\s*background: color-mix\(in srgb, var\(--color-surface-muted\) 50%, transparent\);/);
    expect(css).toMatch(/\.bu-table--cards tbody tr:hover td \{\s*background: transparent;/);
  });

  it("with 960 turns into cards by the same rules as at 640, hover tint removal included, under @media (max-width: 960px), written once however many tables share the width", () => {
    const markup = table({ breakpoint: 960 });
    expect(markup).toMatch(/^<style data-precedence="default" data-href="bu-table-bp-960">[^<]*<\/style><div class="bu-table bu-table--auto bu-table--bp-960">/);
    const [style] = styleTags(markup);
    expect(minifyCss(style)).toBe(sameRulesAt(css, 960));
    expect(minifyCss(style)).toContain(".bu-table.bu-table--bp-960 tbody tr:hover td{background:transparent}");
    const twice = html(
      <>
        <DataTable caption="a" columns={columns} rows={rows} rowKey={(r) => r.id} breakpoint={960} />
        <DataTable caption="b" columns={columns} rows={rows} rowKey={(r) => r.id} breakpoint={960} />
      </>,
    );
    expect(styleTags(twice)).toHaveLength(1);
  });

  it("falls back to 640 for a width outside the offered list", () => {
    const markup = table({ breakpoint: 700 as never });
    expect(markup).toContain("bu-table--bp-640");
    expect(markup).not.toContain("<style");
  });

  it("ignores the breakpoint in the table and cards layouts, which never switch by width", () => {
    for (const layout of ["table", "cards"] as const) {
      const markup = table({ layout, breakpoint: 960 });
      expect(markup, layout).not.toContain("bu-table--bp-");
      expect(markup, layout).not.toContain("<style");
    }
  });
});
