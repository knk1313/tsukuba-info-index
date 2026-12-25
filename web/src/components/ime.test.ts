import { describe, expect, it } from "vitest";
import dialog from "./Dialog.tsx?raw";
import { isEscape } from "./ime";
import searchField from "./SearchField.tsx?raw";

const press = (key: string, keyCode: number, isComposing = false) => ({ key, keyCode, nativeEvent: { isComposing } });

describe("isEscape", () => {
  it("accepts a plain Escape and no other key", () => {
    expect(isEscape(press("Escape", 27))).toBe(true);
    expect(isEscape(press("Enter", 13))).toBe(false);
  });

  it("rejects the Escape that cancels a Japanese IME conversion, so it only undoes the conversion", () => {
    expect(isEscape(press("Escape", 229, true))).toBe(false);
  });

  it("rejects it in Safari too, which reports isComposing false on that key and only leaves keyCode 229", () => {
    expect(isEscape(press("Escape", 229, false))).toBe(false);
  });

  it("is the only Escape check in the components that can hold a text input, because clearing or closing there loses what was typed", () => {
    for (const [name, source] of Object.entries({ Dialog: dialog, SearchField: searchField })) {
      expect(source, name).toContain("isEscape(e)");
      expect(source, name).not.toMatch(/key === "Escape"/);
    }
  });
});
