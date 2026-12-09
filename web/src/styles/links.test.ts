import { describe, expect, it } from "vitest";
import tokens from "./tokens.css?raw";

const all = import.meta.glob<string>("../**/*.css", { query: "?raw", import: "default", eager: true });

function block(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
}

function color(theme: "light" | "dark", name: string): string {
  const selector = theme === "light" ? ":root" : ':root[data-theme="dark"]';
  return block(tokens, selector).match(new RegExp(`${name}:\\s*(#[0-9a-f]{6});`))?.[1] ?? "";
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const textLinks: [string, string][] = [
  ["../components/Prose.css", ".bu-prose a"],
  ["../components/SourceAttribution.css", ".bu-source a"],
  ["../app/site.css", ".app__section-head a"],
  ["../app/site.css", ".app__empty a"],
  ["../app/admin/admin.css", ".admin__main > p a"],
];

const navigationLinks: [string, string][] = [
  ["../components/Breadcrumb.css", ".bu-breadcrumb a"],
  ["../components/TableOfContents.css", ".bu-toc__item a"],
  ["../components/ArticleCard.css", ".bu-card__title a"],
  ["../components/EventCard.css", ".bu-event__title a"],
  ["../components/PlaceCard.css", ".bu-place__title a"],
  ["../components/AuthorProfileCard.css", ".bu-profile__links a"],
  ["../app/admin/admin.css", ".admin__crumb a"],
];

describe("link colors", () => {
  it("takes a blue for links and a purple for visited links from the note.com palette, distinct from the purple that marks AI", () => {
    expect(color("light", "--color-link")).toBe("#3657bf");
    expect(color("light", "--color-link-visited")).toBe("#602a9f");
    expect(color("dark", "--color-link")).toBe("#a1c4ef");
    expect(color("dark", "--color-link-visited")).toBe("#d3b9f9");
    expect(color("light", "--color-link-visited")).not.toBe(color("light", "--color-ai"));
    expect(color("dark", "--color-link-visited")).not.toBe(color("dark", "--color-ai"));
  });

  it("keeps both link colors at 4.5:1 or more against the page and the muted surface in both themes", () => {
    for (const theme of ["light", "dark"] as const) {
      for (const link of ["--color-link", "--color-link-visited"]) {
        for (const ground of ["--color-bg", "--color-surface-muted"]) {
          const ratio = contrast(color(theme, link), color(theme, ground));
          expect(ratio, `${theme} ${link} on ${ground}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it("colors links inside sentences blue and turns them purple once visited, so readers see where a link is and where they have been", () => {
    for (const [file, selector] of textLinks) {
      const css = all[file] ?? "";
      expect(block(css, selector), `${file} ${selector}`).toContain("color: var(--color-link)");
      expect(block(css, `${selector}:visited`), `${file} ${selector}:visited`).toContain("color: var(--color-link-visited)");
    }
  });

  it("leaves navigation, card titles and breadcrumbs in the text color, so a list of cards does not turn purple as it is read", () => {
    for (const [file, selector] of navigationLinks) {
      const css = all[file] ?? "";
      expect(css, file).toContain(`${selector}`);
      expect(css.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\>]/g, "\\$&")}[^{]*\\{[^}]*--color-link`)), `${file} ${selector}`).toBeNull();
    }
  });
});
