"use client";

import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconButton } from "./Button";
import { cx } from "./cx";
import { CloseIcon } from "./icons";
import { isEscape } from "./ime";
import "./Dialog.css";

export const DIALOG_SIZES = ["sm", "md"] as const;
export type DialogSize = (typeof DIALOG_SIZES)[number];

export const DIALOG_PLACEMENTS = ["center", "bottom"] as const;
export type DialogPlacement = (typeof DIALOG_PLACEMENTS)[number];

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  size?: DialogSize;
  placement?: DialogPlacement;
  container?: HTMLElement | null;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  placement = "center",
  container,
}: DialogProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!open || !overlay) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const inerted: Element[] = [];
    for (const el of Array.from(overlay.parentElement?.children ?? [])) {
      if (el !== overlay && !el.hasAttribute("inert")) {
        el.setAttribute("inert", "");
        inerted.push(el);
      }
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const first = bodyRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? dialogRef.current)?.focus();
    return () => {
      for (const el of inerted) el.removeAttribute("inert");
      document.body.style.overflow = previousOverflow;
      previous?.focus();
    };
  }, [open]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (isEscape(e)) {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !dialogRef.current) return;
    const focusables = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (focusables.length === 0) {
      e.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const target = container ?? (typeof document === "undefined" ? null : document.body);
  if (!open || !target) return null;

  return createPortal(
    <div
      ref={overlayRef}
      className={cx("bu-dialog-overlay", `bu-dialog-overlay--${placement}`)}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cx("bu-dialog", `bu-dialog--${size}`, `bu-dialog--${placement}`)}
        onKeyDown={onKeyDown}
      >
        <header className="bu-dialog__header">
          <div>
            <h2 id={titleId} className="bu-dialog__title">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="bu-dialog__description">
                {description}
              </p>
            )}
          </div>
          <IconButton label="閉じる" icon={<CloseIcon size={18} />} size="sm" onClick={onClose} />
        </header>
        {children !== undefined && (
          <div ref={bodyRef} className="bu-dialog__body">
            {children}
          </div>
        )}
        {footer && <footer className="bu-dialog__footer">{footer}</footer>}
      </div>
    </div>,
    target,
  );
}
