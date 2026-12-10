"use client";

import { useId, useState } from "react";
import { cx } from "./cx";
import "./TableOfContents.css";

export interface TocItem {
  id: string;
  label: string;
  level: 2 | 3;
}

export interface NumberedTocItem extends TocItem {
  number: string;
}

export function numberHeadings(items: readonly TocItem[]): NumberedTocItem[] {
  let section = 0;
  let sub = 0;
  return items.map((item) => {
    if (item.level === 2) {
      section += 1;
      sub = 0;
      return { ...item, number: `${section}.` };
    }
    sub += 1;
    return { ...item, number: `${section}-${sub}.` };
  });
}

export interface TableOfContentsProps {
  items: readonly TocItem[];
  title?: string;
  collapseAfter?: number;
  numbered?: boolean;
  className?: string;
}

export function TableOfContents({
  items,
  title = "目次",
  collapseAfter = 8,
  numbered = true,
  className,
}: TableOfContentsProps) {
  const [expanded, setExpanded] = useState(false);
  const titleId = useId();
  const listId = useId();
  const entries = numberHeadings(items);
  const collapsible = entries.length > collapseAfter;
  const visible = collapsible && !expanded ? entries.slice(0, collapseAfter) : entries;
  return (
    <nav className={cx("bu-toc", className)} aria-labelledby={titleId}>
      <h2 id={titleId} className="bu-toc__title">
        {title}
      </h2>
      <ol id={listId} className="bu-toc__list">
        {visible.map((item) => (
          <li key={item.id} className={`bu-toc__item bu-toc__item--h${item.level}`}>
            <a href={`#${item.id}`}>
              {numbered && <span className="bu-toc__number">{item.number}</span>}
              <span className="bu-toc__label">{item.label}</span>
            </a>
          </li>
        ))}
      </ol>
      {collapsible && (
        <button
          type="button"
          className="bu-toc__toggle"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((e) => !e)}
        >
          {expanded ? "閉じる" : `すべて表示（${entries.length}件）`}
        </button>
      )}
    </nav>
  );
}
