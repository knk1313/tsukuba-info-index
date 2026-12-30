import type { ReactNode } from "react";
import { BreakpointStyle, breakpointClass, resolveBreakpoint, type Breakpoint } from "./breakpoint";
import { cx } from "./cx";
import { SortIcon } from "./icons";
import "./DataTable.css";

export const DATA_TABLE_LAYOUTS = ["auto", "table", "cards"] as const;
export type DataTableLayout = (typeof DATA_TABLE_LAYOUTS)[number];

export type SortDirection = "asc" | "desc";

export interface DataTableColumn<Row> {
  key: string;
  header: string;
  cell: (row: Row) => ReactNode;
  width?: string;
  sortKey?: string;
  align?: "start" | "end";
}

export interface DataTableSort {
  key: string;
  direction: SortDirection;
}

export interface DataTableProps<Row> {
  caption: string;
  columns: readonly DataTableColumn<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  rowHref?: (row: Row) => string;
  sort?: DataTableSort | null;
  sortHref?: (key: string, direction: SortDirection) => string;
  empty?: ReactNode;
  layout?: DataTableLayout;
  breakpoint?: Breakpoint;
  className?: string;
}

const cardRules = (s: string) =>
  `${s}{overflow:visible;border:0;background:transparent}` +
  `${s} table,${s} thead,${s} tbody,${s} tr,${s} td{display:block}` +
  `${s} thead tr{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}` +
  `${s} th{padding:4px 10px;border:1px solid var(--color-border);border-radius:var(--radius-full);background:var(--color-surface)}` +
  `${s} th.is-static{display:none}` +
  `${s} tbody{display:flex;flex-direction:column;gap:12px}` +
  `${s} tbody tr{padding:12px 14px;border:1px solid var(--color-border);border-radius:var(--radius-md);background:var(--color-surface)}` +
  `${s} td,${s} td.is-end{display:grid;grid-template-columns:6em minmax(0,1fr);gap:8px;padding:4px 0;border:0;text-align:start;justify-items:start;align-items:start;overflow-wrap:anywhere}` +
  `${s} td::before{content:attr(data-label);display:flex;align-items:center;min-height:calc(var(--text-sm) * var(--leading-normal));color:var(--color-text-muted);font-size:var(--text-xs);font-weight:var(--font-weight-bold)}` +
  `${s} td.bu-table__empty{display:block}` +
  `${s} td.bu-table__empty::before{content:none}` +
  `${s} tbody tr:hover td{background:transparent}`;

const ARIA_SORT = { asc: "ascending", desc: "descending" } as const;
const SORT_WORDS = { asc: "昇順", desc: "降順" } as const;

function HeaderCell<Row>({
  column,
  sort,
  sortHref,
}: {
  column: DataTableColumn<Row>;
  sort?: DataTableSort | null;
  sortHref?: (key: string, direction: SortDirection) => string;
}) {
  const sortable = column.sortKey !== undefined;
  const active = sortable && sort && sort.key === column.sortKey ? sort.direction : null;
  const next: SortDirection = active === "asc" ? "desc" : "asc";
  return (
    <th
      scope="col"
      aria-sort={sortable ? (active ? ARIA_SORT[active] : "none") : undefined}
      className={cx(sortable ? "is-sortable" : "is-static", column.align === "end" && "is-end")}
      style={column.width ? { width: column.width } : undefined}
    >
      {sortable && sortHref ? (
        <a className="bu-table__sort" href={sortHref(column.sortKey!, next)}>
          {column.header}
          <SortIcon size={14} direction={active ?? undefined} className={cx("bu-table__sorticon", active && "is-active")} />
          <span className="bu-table__sr">（{SORT_WORDS[next]}に並べ替える）</span>
        </a>
      ) : (
        column.header
      )}
    </th>
  );
}

export function DataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  rowHref,
  sort,
  sortHref,
  empty = "データがありません。",
  layout = "auto",
  breakpoint,
  className,
}: DataTableProps<Row>) {
  const px = layout === "auto" ? resolveBreakpoint(breakpoint) : undefined;
  return (
    <>
      {px !== undefined && <BreakpointStyle name="bu-table" px={px} rules={cardRules} />}
      <div className={cx("bu-table", `bu-table--${layout}`, px !== undefined && breakpointClass("bu-table", px), className)}>
        <table>
          <caption className="bu-table__caption">{caption}</caption>
          <thead>
            <tr>
              {columns.map((column) => (
                <HeaderCell key={column.key} column={column} sort={sort} sortHref={sortHref} />
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="bu-table__empty" colSpan={columns.length}>
                  {empty}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={rowKey(row)}>
                  {columns.map((column, i) => (
                    <td key={column.key} data-label={column.header} className={column.align === "end" ? "is-end" : undefined}>
                      {i === 0 && rowHref ? (
                        <a className="bu-table__rowlink" href={rowHref(row)}>
                          {column.cell(row)}
                        </a>
                      ) : (
                        column.cell(row)
                      )}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
