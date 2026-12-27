"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./cx";
import "./Tabs.css";

export const TABS_VARIANTS = ["underline", "pill"] as const;
export type TabsVariant = (typeof TABS_VARIANTS)[number];

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  content?: ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  label: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (id: string) => void;
  variant?: TabsVariant;
  className?: string;
}

export function tabAfterKey(
  { key, altKey, ctrlKey, metaKey }: Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey">,
  index: number,
  count: number,
): number | null {
  if (altKey || ctrlKey || metaKey) return null;
  if (key === "ArrowRight") return (index + 1) % count;
  if (key === "ArrowLeft") return (index - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

export function Tabs({ items, label, value, defaultValue, onValueChange, variant = "underline", className }: TabsProps) {
  const baseId = useId();
  const [internal, setInternal] = useState(defaultValue ?? items[0]?.id);
  const selected = value ?? internal;
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const active = items.find((item) => item.id === selected);

  const select = (id: string) => {
    if (value === undefined) setInternal(id);
    onValueChange?.(id);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = tabAfterKey(e, items.findIndex((item) => item.id === selected), items.length);
    if (next === null) return;
    e.preventDefault();
    const id = items[next].id;
    select(id);
    tabRefs.current.get(id)?.focus();
  };

  return (
    <div className={cx("bu-tabs", `bu-tabs--${variant}`, className)}>
      <div className="bu-tabs__list" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
        {items.map((item) => {
          const isSelected = item.id === selected;
          return (
            <button
              key={item.id}
              ref={(el) => {
                if (el) tabRefs.current.set(item.id, el);
                else tabRefs.current.delete(item.id);
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${item.id}`}
              aria-selected={isSelected}
              aria-controls={item.content !== undefined ? `${baseId}-panel` : undefined}
              tabIndex={isSelected ? 0 : -1}
              className="bu-tabs__tab"
              onClick={() => select(item.id)}
            >
              {item.label}
              {item.count !== undefined && <span className="bu-tabs__count">{item.count}</span>}
            </button>
          );
        })}
      </div>
      {active?.content !== undefined && (
        <div
          className="bu-tabs__panel"
          role="tabpanel"
          id={`${baseId}-panel`}
          aria-labelledby={`${baseId}-tab-${active.id}`}
          tabIndex={0}
        >
          {active.content}
        </div>
      )}
    </div>
  );
}
