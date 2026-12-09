import { cx } from "./cx";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";
import "./Pagination.css";

export type PaginationItem = number | "start-ellipsis" | "end-ellipsis";

export interface PaginationProps {
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
  siblings?: number;
  label?: string;
  className?: string;
}

function clampPage(page: number, totalPages: number): number {
  const whole = Math.round(page);
  if (!Number.isFinite(whole) || whole < 1) return 1;
  return Math.min(whole, totalPages);
}

export function paginationItems(page: number, totalPages: number, siblings = 1): PaginationItem[] {
  const current = clampPage(page, totalPages);
  const shown = new Set([1, totalPages]);
  for (let p = current - siblings; p <= current + siblings; p++) if (p >= 1 && p <= totalPages) shown.add(p);
  const pages = [...shown].sort((a, b) => a - b);
  const items: PaginationItem[] = [];
  pages.forEach((p, i) => {
    const previous = pages[i - 1];
    if (previous !== undefined && p - previous === 2) items.push(p - 1);
    else if (previous !== undefined && p - previous > 2) items.push(p > current ? "end-ellipsis" : "start-ellipsis");
    items.push(p);
  });
  return items;
}

function Step({ direction, href }: { direction: "prev" | "next"; href: string | null }) {
  const content =
    direction === "prev" ? (
      <>
        <ChevronLeftIcon size={16} />
        前へ
      </>
    ) : (
      <>
        次へ
        <ChevronRightIcon size={16} />
      </>
    );
  if (href === null) {
    return (
      <span className="bu-pagination__step is-disabled" aria-disabled="true">
        {content}
      </span>
    );
  }
  return (
    <a className="bu-pagination__step" href={href} rel={direction}>
      {content}
    </a>
  );
}

export function Pagination({ page, totalPages, hrefFor, siblings = 1, label = "ページ送り", className }: PaginationProps) {
  if (!Number.isFinite(totalPages) || totalPages <= 1) return null;
  const current = clampPage(page, totalPages);
  return (
    <nav className={cx("bu-pagination", className)} aria-label={label}>
      <ul className="bu-pagination__list">
        <li>
          <Step direction="prev" href={current > 1 ? hrefFor(current - 1) : null} />
        </li>
        {paginationItems(current, totalPages, siblings).map((item) =>
          typeof item === "number" ? (
            <li key={item}>
              <a
                className="bu-pagination__page"
                href={hrefFor(item)}
                aria-current={item === current ? "page" : undefined}
                aria-label={`${item}ページ`}
              >
                {item}
              </a>
            </li>
          ) : (
            <li key={item} className="bu-pagination__ellipsis" aria-hidden="true">
              …
            </li>
          ),
        )}
        <li>
          <Step direction="next" href={current < totalPages ? hrefFor(current + 1) : null} />
        </li>
      </ul>
    </nav>
  );
}
