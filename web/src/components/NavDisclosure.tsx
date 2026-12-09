"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { cx } from "./cx";
import { CloseIcon, MenuIcon } from "./icons";
import "./NavDisclosure.css";

export type DisclosureSignal =
  | { kind: "key"; key: string }
  | { kind: "pointer"; inside: boolean }
  | { kind: "click"; onLink: boolean };

export function closesOn(signal: DisclosureSignal): boolean {
  if (signal.kind === "key") return signal.key === "Escape";
  if (signal.kind === "pointer") return !signal.inside;
  return signal.onLink;
}

export interface NavDisclosureProps {
  toggleLabel?: string;
  toggleExtra?: ReactNode;
  align?: "start" | "end";
  className?: string;
  children: ReactNode;
}

export function NavDisclosure({ toggleLabel = "メニューを開く", toggleExtra, align = "end", className, children }: NavDisclosureProps) {
  const ref = useRef<HTMLDetailsElement>(null);
  const summaryRef = useRef<HTMLElement>(null);
  const [enhanced, setEnhanced] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setEnhanced(true);
  }, []);

  useEffect(() => {
    const details = ref.current;
    if (!open || !details) return;
    const doc = details.ownerDocument;
    const close = (refocus: boolean) => {
      const hadFocus = details.contains(doc.activeElement);
      details.open = false;
      if (refocus && hadFocus) summaryRef.current?.focus();
    };
    const onKey = (event: KeyboardEvent) => {
      if (closesOn({ kind: "key", key: event.key })) close(true);
    };
    const onPointer = (event: PointerEvent) => {
      if (closesOn({ kind: "pointer", inside: event.target instanceof Node && details.contains(event.target) })) close(false);
    };
    doc.addEventListener("keydown", onKey);
    doc.addEventListener("pointerdown", onPointer);
    return () => {
      doc.removeEventListener("keydown", onKey);
      doc.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const onPanelClick = (event: MouseEvent<HTMLDivElement>) => {
    const onLink = event.target instanceof Element && event.target.closest("a") !== null;
    if (closesOn({ kind: "click", onLink }) && ref.current) ref.current.open = false;
  };

  return (
    <details ref={ref} className={cx("bu-navdisclosure", align === "start" && "bu-navdisclosure--start", className)} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary
        ref={summaryRef}
        className="bu-navdisclosure__toggle"
        aria-label={toggleLabel}
        aria-expanded={enhanced ? open : undefined}
      >
        <MenuIcon className="bu-navdisclosure__open-icon" size={20} />
        <CloseIcon className="bu-navdisclosure__close-icon" size={20} />
        {toggleExtra}
      </summary>
      <div className="bu-navdisclosure__panel" onClick={onPanelClick}>
        {children}
      </div>
    </details>
  );
}
