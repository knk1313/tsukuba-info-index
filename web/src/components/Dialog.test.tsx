import { describe, expect, it } from "vitest";
import css from "./Dialog.css?raw";
import { DIALOG_PLACEMENTS } from ".";

const rule = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
};

describe("Dialog placement", () => {
  it("offers the centered modal and a sheet that rises from the bottom", () => {
    expect(DIALOG_PLACEMENTS).toEqual(["center", "bottom"]);
  });

  it("pins the bottom sheet to the bottom edge with only its top corners rounded", () => {
    expect(rule(".bu-dialog-overlay--bottom")).toContain("place-items: end center");
    expect(rule(".bu-dialog-overlay--bottom")).toContain("padding: 24px 0 0");
    expect(rule(".bu-dialog--bottom")).toContain("border-radius: var(--radius-lg) var(--radius-lg) 0 0");
  });

  it("keeps the sheet clear of the home indicator on phones", () => {
    expect(rule(".bu-dialog--bottom")).toContain("env(safe-area-inset-bottom)");
  });

  it("slides the sheet in only when the reader has not asked for reduced motion", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.bu-dialog--bottom \{\s*animation:/);
  });
});
