"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconButton, type IconButtonSize } from "./Button";
import { cx } from "./cx";
import { MoreIcon } from "./icons";
import { MENU_PLACEMENTS, menuPosition, type MenuPlacement } from "./menuPosition";
import "./Menu.css";

export { MENU_PLACEMENTS, type MenuPlacement };

export interface MenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  href?: string;
  danger?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
}

export interface MenuProps {
  label: string;
  items: MenuItem[];
  placement?: MenuPlacement;
  triggerIcon?: ReactNode;
  triggerSize?: IconButtonSize;
  container?: HTMLElement | null;
}

export function menuDismissal(key: string): "cancel" | "leave" | null {
  if (key === "Escape") return "cancel";
  return key === "Tab" ? "leave" : null;
}

export function Menu({
  label,
  items,
  placement = "bottom-end",
  triggerIcon,
  triggerSize = "sm",
  container,
}: MenuProps) {
  const [open, setOpen] = useState(false);
  const [initialFocus, setInitialFocus] = useState<"first" | "last">("first");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLElement | null>>([]);
  const menuId = useId();

  const enabledIndexes = items.flatMap((item, i) => (item.disabled ? [] : [i]));

  const close = (restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  };

  const openWith = (focus: "first" | "last") => {
    setInitialFocus(focus);
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (!open) return;
    let frame = 0;
    let last = "";
    const update = () => {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (trigger && menu) {
        const { top, left } = menuPosition(
          trigger.getBoundingClientRect(),
          { w: menu.offsetWidth, h: menu.offsetHeight },
          placement,
          { w: window.innerWidth, h: window.innerHeight },
        );
        const key = `${top},${left}`;
        if (key !== last) {
          last = key;
          menu.style.top = `${top}px`;
          menu.style.left = `${left}px`;
        }
      }
      frame = requestAnimationFrame(update);
    };
    update();
    return () => cancelAnimationFrame(frame);
  }, [open, placement]);

  useEffect(() => {
    if (!open) return;
    const index = initialFocus === "first" ? enabledIndexes[0] : enabledIndexes[enabledIndexes.length - 1];
    if (index !== undefined) itemRefs.current[index]?.focus();
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) close(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open]);

  const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const dismissal = menuDismissal(e.key);
    if (dismissal) {
      if (dismissal === "cancel") {
        e.preventDefault();
        e.stopPropagation();
      }
      close(true);
      return;
    }
    const current = itemRefs.current.findIndex((el) => el === document.activeElement);
    const pos = enabledIndexes.indexOf(current);
    let next: number | undefined;
    if (e.key === "ArrowDown") next = enabledIndexes[(pos + 1) % enabledIndexes.length];
    else if (e.key === "ArrowUp") next = enabledIndexes[(pos - 1 + enabledIndexes.length) % enabledIndexes.length];
    else if (e.key === "Home") next = enabledIndexes[0];
    else if (e.key === "End") next = enabledIndexes[enabledIndexes.length - 1];
    if (next === undefined) return;
    e.preventDefault();
    itemRefs.current[next]?.focus();
  };

  const target = container ?? (typeof document === "undefined" ? null : document.body);

  return (
    <>
      <IconButton
        ref={triggerRef}
        label={label}
        icon={triggerIcon ?? <MoreIcon size={triggerSize === "sm" ? 18 : 20} />}
        size={triggerSize}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? close(false) : openWith("first"))}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            openWith(e.key === "ArrowDown" ? "first" : "last");
          }
        }}
      />
      {open &&
        target &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={label}
            className="bu-menu"
            style={{ top: -9999, left: -9999 }}
            onKeyDown={onMenuKeyDown}
          >
            {items.map((item, i) => {
              const className = cx("bu-menu__item", item.danger && "is-danger");
              const content = (
                <>
                  {item.icon && <span className="bu-menu__icon">{item.icon}</span>}
                  {item.label}
                </>
              );
              const setRef = (el: HTMLElement | null) => {
                itemRefs.current[i] = el;
              };
              if (item.href && !item.disabled) {
                return (
                  <a
                    key={item.id}
                    ref={setRef}
                    role="menuitem"
                    tabIndex={-1}
                    className={className}
                    href={item.href}
                    onClick={() => close(true)}
                  >
                    {content}
                  </a>
                );
              }
              return (
                <button
                  key={item.id}
                  ref={setRef}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className={className}
                  aria-disabled={item.disabled || undefined}
                  onClick={() => {
                    if (item.disabled) return;
                    item.onSelect?.();
                    close(true);
                  }}
                >
                  {content}
                </button>
              );
            })}
          </div>,
          target,
        )}
    </>
  );
}
