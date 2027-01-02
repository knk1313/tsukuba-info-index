"use client";

import { useEffect } from "react";
import Lenis, { type LenisOptions } from "lenis";

export const SCROLL_OPTIONS = {
  autoRaf: true,
  allowNestedScroll: true,
  stopInertiaOnNavigate: true,
  virtualScroll: () => document.body.style.overflow !== "hidden",
} satisfies LenisOptions;

export function SmoothScroll() {
  useEffect(() => {
    const lenis = new Lenis(SCROLL_OPTIONS);
    return () => lenis.destroy();
  }, []);

  return null;
}
