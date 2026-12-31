import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SmoothScroll } from "./SmoothScroll";
import source from "./SmoothScroll.tsx?raw";

describe("SmoothScroll", () => {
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
    expect(source).toMatch(/autoRaf:\s*true/);
  });

  it("does not re-implement reduced-motion handling, which Lenis already respects by default", () => {
    expect(source).not.toMatch(/prefers-reduced-motion/);
    expect(source).not.toMatch(/respectReducedMotion/);
  });
});
