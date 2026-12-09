import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Pagination, paginationItems } from ".";
import source from "./Pagination.tsx?raw";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const hrefFor = (page: number) => (page === 1 ? "/events" : `/events?page=${page}`);
const shape = (page: number, total: number, siblings?: number) =>
  paginationItems(page, total, siblings).map((item) => (typeof item === "number" ? item : "…"));

describe("paginationItems", () => {
  it("keeps the first, the last and the current page with one neighbour on each side, folding the rest", () => {
    expect(shape(5, 20)).toEqual([1, "…", 4, 5, 6, "…", 20]);
  });

  it("shows a single hidden page instead of an ellipsis, since the ellipsis would take the same room", () => {
    expect(shape(4, 20)).toEqual([1, 2, 3, 4, 5, "…", 20]);
    expect(shape(17, 20)).toEqual([1, "…", 16, 17, 18, 19, 20]);
  });

  it("folds only one side at either end", () => {
    expect(shape(1, 20)).toEqual([1, 2, "…", 20]);
    expect(shape(20, 20)).toEqual([1, "…", 19, 20]);
  });

  it("lists every page when there are few", () => {
    expect(shape(2, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("widens the window with more siblings", () => {
    expect(shape(10, 20, 2)).toEqual([1, "…", 8, 9, 10, 11, 12, "…", 20]);
  });

  it("gives the two ellipses different keys", () => {
    expect(paginationItems(10, 20).filter((i) => typeof i !== "number")).toEqual(["start-ellipsis", "end-ellipsis"]);
  });
});

describe("Pagination", () => {
  it("renders nothing when everything fits on one page", () => {
    expect(html(<Pagination page={1} totalPages={1} hrefFor={hrefFor} />)).toBe("");
    expect(html(<Pagination page={1} totalPages={0} hrefFor={hrefFor} />)).toBe("");
  });

  it("is a navigation landmark named for screen readers", () => {
    expect(html(<Pagination page={5} totalPages={20} hrefFor={hrefFor} />)).toMatch(/^<nav class="bu-pagination" aria-label="ページ送り">/);
  });

  it("links every page with a plain anchor built by hrefFor, so crawlers can follow them", () => {
    const markup = html(<Pagination page={5} totalPages={20} hrefFor={hrefFor} />);
    expect(markup).toContain('href="/events"');
    expect(markup).toContain('href="/events?page=20"');
    expect(markup).not.toContain("<button");
  });

  it("marks the current page with aria-current=page", () => {
    expect(html(<Pagination page={5} totalPages={20} hrefFor={hrefFor} />)).toMatch(/<a [^>]*href="\/events\?page=5" aria-current="page"[^>]*>5<\/a>/);
  });

  it("links 前へ and 次へ to the neighbouring pages with rel=prev and rel=next", () => {
    const markup = html(<Pagination page={5} totalPages={20} hrefFor={hrefFor} />);
    expect(markup).toMatch(/<a class="bu-pagination__step" href="\/events\?page=4" rel="prev">.*前へ<\/a>/);
    expect(markup).toMatch(/<a class="bu-pagination__step" href="\/events\?page=6" rel="next">次へ<svg/);
  });

  it("shows 前へ on the first page and 次へ on the last as disabled text that is not a link", () => {
    expect(html(<Pagination page={1} totalPages={20} hrefFor={hrefFor} />)).toMatch(
      /<span class="bu-pagination__step is-disabled" aria-disabled="true">.*前へ<\/span>/,
    );
    expect(html(<Pagination page={20} totalPages={20} hrefFor={hrefFor} />)).toMatch(
      /<span class="bu-pagination__step is-disabled" aria-disabled="true">次へ<svg/,
    );
  });

  it("hides the ellipsis from screen readers", () => {
    expect(html(<Pagination page={5} totalPages={20} hrefFor={hrefFor} />)).toContain(
      '<li class="bu-pagination__ellipsis" aria-hidden="true">…</li>',
    );
  });

  it("treats a page outside the range or not a whole number as the nearest valid page instead of failing", () => {
    expect(html(<Pagination page={99} totalPages={20} hrefFor={hrefFor} />)).toMatch(/aria-current="page"[^>]*>20</);
    expect(html(<Pagination page={0} totalPages={20} hrefFor={hrefFor} />)).toMatch(/aria-current="page"[^>]*>1</);
    expect(html(<Pagination page={Number.NaN} totalPages={20} hrefFor={hrefFor} />)).toMatch(/aria-current="page"[^>]*>1</);
  });

  it("is a server component, because hrefFor is a function and cannot cross into a client component", () => {
    expect(source).not.toContain('"use client"');
  });
});
