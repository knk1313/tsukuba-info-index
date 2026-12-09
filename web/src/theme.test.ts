import { afterEach, describe, expect, it, vi } from "vitest";
import tokens from "./styles/tokens.css?raw";
import { getTheme, initTheme, setTheme } from "./theme";

function stubPage(theme: string | undefined, prefersDark: boolean) {
  const dataset: Record<string, string> = theme ? { theme } : {};
  vi.stubGlobal("document", { documentElement: { dataset } });
  vi.stubGlobal("window", { matchMedia: () => ({ matches: prefersDark }) });
  return dataset;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("theme", () => {
  it("applies the theme to the html element, so portals in body follow it too", () => {
    const dataset = stubPage(undefined, false);
    setTheme("dark");
    expect(dataset.theme).toBe("dark");
  });

  it("reads light for anything other than dark", () => {
    stubPage("sepia", false);
    expect(getTheme()).toBe("light");
    stubPage("dark", false);
    expect(getTheme()).toBe("dark");
  });

  it("follows the system preference when no theme is set yet", () => {
    const dataset = stubPage(undefined, true);
    initTheme();
    expect(dataset.theme).toBe("dark");
  });

  it("keeps a theme that is already set", () => {
    const dataset = stubPage("light", true);
    initTheme();
    expect(dataset.theme).toBe("light");
  });
});

describe("design tokens", () => {
  const block = (selector: string) => {
    const start = tokens.indexOf(`${selector} {`);
    return tokens.slice(start, tokens.indexOf("}", start));
  };
  const colorNames = (css: string) => new Set(css.match(/--color-[\w-]+(?=:)/g));

  it("defines light as the default and dark under data-theme=dark", () => {
    expect(block(":root")).toContain("color-scheme: light");
    expect(block(':root[data-theme="dark"]')).toContain("color-scheme: dark");
  });

  it("gives every light color a dark counterpart", () => {
    expect(colorNames(block(":root")).size).toBeGreaterThan(10);
    expect(colorNames(block(':root[data-theme="dark"]'))).toEqual(colorNames(block(":root")));
  });
});
