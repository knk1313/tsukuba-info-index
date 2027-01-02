import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import dialog from "../components/Dialog.tsx?raw";
import { SCROLL_OPTIONS, SmoothScroll } from "./SmoothScroll";
import source from "./SmoothScroll.tsx?raw";

describe("SmoothScroll", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("renders nothing itself — it only runs a side effect", () => {
    expect(renderToStaticMarkup(<SmoothScroll />)).toBe("");
  });

  it("is a client component, since it touches window through Lenis", () => {
    expect(source).toMatch(/^"use client";/);
  });

  it("destroys the Lenis instance on unmount, so no instance leaks across navigations", () => {
    expect(source).toMatch(/return\s*\(\)\s*=>\s*lenis\.destroy\(\)/);
  });

  it("lets Lenis run its own animation loop instead of wiring requestAnimationFrame by hand", () => {
    expect(SCROLL_OPTIONS.autoRaf).toBe(true);
    expect(source).toContain("new Lenis(SCROLL_OPTIONS)");
  });

  it("does not re-implement reduced-motion handling, which Lenis already respects by default", () => {
    expect(source).not.toMatch(/prefers-reduced-motion/);
    expect(source).not.toMatch(/respectReducedMotion/);
  });

  it("lets the wheel scroll a part that scrolls by itself, like the months beside the calendar, whose last weeks could not be reached on a short window; the cost is reading the style of the elements under the pointer", () => {
    expect(SCROLL_OPTIONS.allowNestedScroll).toBe(true);
  });

  it("leaves the wheel to the browser while a dialog locks the page, so the sheet scrolls and the page behind it stays; it knows the lock by the style that Dialog writes", () => {
    const body = { style: { overflow: "" } };
    vi.stubGlobal("document", { body });
    expect(SCROLL_OPTIONS.virtualScroll()).toBe(true);
    body.style.overflow = "hidden";
    expect(SCROLL_OPTIONS.virtualScroll()).toBe(false);
    expect(dialog).toContain('document.body.style.overflow = "hidden";');
  });

  it("stops gliding when a link to another page is pressed, since the glide went on after the move and the next page opened partway down; links within the page keep gliding", () => {
    expect(SCROLL_OPTIONS.stopInertiaOnNavigate).toBe(true);
  });
});
