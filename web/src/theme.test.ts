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

  it("starts every page in light even when the system prefers dark, so the home, events and admin pages look as white as the article page, leaving dark to setTheme", () => {
    const dataset = stubPage(undefined, true);
    initTheme();
    expect(dataset.theme).toBe("light");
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

describe("colors follow note.com", () => {
  const block = (selector: string) => {
    const start = tokens.indexOf(`${selector} {`);
    return tokens.slice(start, tokens.indexOf("}", start));
  };
  const color = (selector: string, name: string) => block(selector).match(new RegExp(`${name}:\\s*([^;]+);`))?.[1];
  const light = (name: string) => color(":root", name);
  const dark = (name: string) => color(':root[data-theme="dark"]', name);

  it("sets ink #08131A on a white page with the cool gray #F5F8FA for muted surfaces, dropping the warm paper tone", () => {
    expect(light("--color-bg")).toBe("#ffffff");
    expect(light("--color-surface")).toBe("#ffffff");
    expect(light("--color-surface-muted")).toBe("#f5f8fa");
    expect(light("--color-text")).toBe("#08131a");
  });

  it("uses ink as the accent, so primary buttons and the current tab are black like note.com, not a brand red, while links in sentences take their own blue", () => {
    expect(light("--color-accent")).toBe(light("--color-text"));
    expect(light("--color-on-accent")).toBe("#ffffff");
    expect(dark("--color-on-accent")).toBe(dark("--color-bg"));
  });

  it("keeps opaque grays for muted text and borders, matching note.com's translucent ink on white, so they stay the same on muted surfaces", () => {
    expect(light("--color-text-muted")).toBe("#5a656b");
    expect(light("--color-border")).toBe("#dce0e3");
  });

  it("colors a pressed like pink, the one place note.com leaves its ink", () => {
    expect(light("--color-like")).toBe("#d13e5c");
    expect(dark("--color-like")).toBe("#f0718a");
  });

  it("takes the status colors of note.com: danger, caution, success, and the blue of its answers for info", () => {
    expect(light("--color-danger")).toBe("#b22323");
    expect(light("--color-warning")).toBe("#916626");
    expect(light("--color-success")).toBe("#1e7b65");
    expect(light("--color-info")).toBe("#43709d");
  });

  it("goes dark on note.com's blue-black #202A30 rather than a warm brown", () => {
    expect(dark("--color-bg")).toBe("#202a30");
    expect(dark("--color-surface-muted")).toBe("#08131a");
  });
});
