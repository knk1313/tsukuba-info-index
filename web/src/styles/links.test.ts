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
  ["../components/Prose.css", ".bu-prose a:where(:not([class]))"],
  ["../components/SourceAttribution.css", ".bu-source a"],
  ["../components/ArticleCard.css", ".bu-card__title a"],
  ["../components/EventCard.css", ".bu-event__title a"],
  ["../components/PlaceCard.css", ".bu-place__title a"],
  ["../components/Breadcrumb.css", ".bu-breadcrumb a"],
  ["../components/AuthorByline.css", "a.bu-byline__name"],
  ["../components/AuthorProfileCard.css", "a.bu-profile__name"],
  ["../components/AuthorProfileCard.css", ".bu-profile__links a"],
  ["../components/DataTable.css", ".bu-table__rowlink"],
  ["../components/FilterPanel.css", ".bu-filter__clear"],
  ["../components/ReviewComparison.css", ".bu-review__source"],
  ["../components/Alert.css", ".bu-alert__action"],
  ["../app/site.css", ".app__section-head a"],
  ["../area/page.css", ".app__empty a"],
  ["../area/page.css", ".app__note a"],
  ["../area/page.css", ".app__links a"],
  ["../app/admin/admin.css", ".admin__main > p a"],
  ["../app/admin/admin.css", ".admin__crumb a"],
  ["../app/admin/admin.css", ".admin__site"],
  ["../app/admin/admin.css", ".admin__cancel"],
  ["../app/admin/admin-site.css", ".admin__main .bu-table td a:not([class])"],
];

const controls: [string, string][] = [
  ["../components/NavMenu.css", ".bu-navmenu__link"],
  ["../components/AdminNav.css", ".bu-adminnav__link"],
  ["../components/Tag.css", ".bu-tag"],
  ["../components/ShortcutLinks.css", ".bu-shortcuts__link"],
  ["../components/Pagination.css", ".bu-pagination__"],
  ["../components/Menu.css", ".bu-menu__item"],
  ["../components/LinkCard.css", ".bu-linkcard"],
  ["../components/DataTable.css", ".bu-table__sort"],
  ["../app/_site/CityTiles.css", ".app__city-link"],
  ["../app/_site/ParkMapLink.css", ".app__park-entry"],
  ["../area/SiteHeader.css", ".app__logo"],
  ["../app/admin/admin.css", ".admin__brand"],
];

function escape(selector: string): string {
  return selector.replace(/[.*+?^${}()|[\]\\>]/g, "\\$&");
}

describe("link colors", () => {
  it("takes a blue for links and a purple for visited links from the note.com palette, distinct from the purple that marks AI", () => {
    expect(color("light", "--color-link")).toBe("#3657bf");
    expect(color("light", "--color-link-visited")).toBe("#602a9f");
    expect(color("dark", "--color-link")).toBe("#a1c4ef");
    expect(color("dark", "--color-link-visited")).toBe("#d3b9f9");
    expect(color("light", "--color-link-visited")).not.toBe(color("light", "--color-ai"));
    expect(color("dark", "--color-link-visited")).not.toBe(color("dark", "--color-ai"));
  });

  it("keeps both link colors at 4.5:1 or more against every ground a text link sits on, the tinted alert and review panels included, in both themes", () => {
    const grounds = ["--color-bg", "--color-surface-muted", "--color-info-soft", "--color-success-soft", "--color-warning-soft", "--color-danger-soft"];
    for (const theme of ["light", "dark"] as const) {
      for (const link of ["--color-link", "--color-link-visited"]) {
        for (const ground of grounds) {
          const ratio = contrast(color(theme, link), color(theme, ground));
          expect(ratio, `${theme} ${link} on ${ground}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it("gives a bare link with no class the link colors and an underline, without outranking any class that styles a control", () => {
    expect(block(tokens, ":where(a)")).toContain("color: var(--color-link)");
    expect(block(tokens, ":where(a)")).toContain("text-decoration: underline");
    expect(block(tokens, ":where(a:visited)")).toContain("color: var(--color-link-visited)");
  });

  it("draws every text link that moves to another page or place, card titles, breadcrumbs and the table of contents included, in blue with an underline in the link color, and purple once visited", () => {
    for (const [file, selector] of textLinks) {
      const css = all[file] ?? "";
      const rule = block(css, selector);
      expect(rule, `${file} ${selector}`).toContain("color: var(--color-link)");
      expect(rule, `${file} ${selector}`).toContain("text-decoration: underline");
      expect(rule, `${file} ${selector}`).not.toContain("text-decoration-color");
      expect(block(css, `${selector}:visited`), `${file} ${selector}:visited`).toContain("color: var(--color-link-visited)");
    }
  });

  it("styles only the bare links of body text inside Prose, so a link card, tag or button set in an article keeps its own color and no underline", () => {
    const css = all["../components/Prose.css"] ?? "";
    const selectors = [...css.matchAll(/^([^{}@]*\ba\b[^{}]*)\{/gm)].map((m) => m[1].trim());
    expect(selectors.length).toBeGreaterThan(0);
    for (const selector of selectors) expect(selector).toMatch(/^\.bu-prose a:where\(:not\(\[class\]\)\)(:visited|:focus-visible)?$/);
  });

  it("underlines only the heading text of a table of contents entry, not its muted number, while the whole entry takes the link colors", () => {
    const css = all["../components/TableOfContents.css"] ?? "";
    expect(block(css, ".bu-toc__item a")).toContain("color: var(--color-link)");
    expect(block(css, ".bu-toc__item a")).toContain("text-decoration: none");
    expect(block(css, ".bu-toc__item a:visited")).toContain("color: var(--color-link-visited)");
    expect(block(css, ".bu-toc__label")).toContain("text-decoration: underline");
    expect(block(css, ".bu-toc__number")).not.toContain("text-decoration: underline");
  });

  it("keeps the title of an ended event in the muted color, visited or not, and still underlined so it reads as a link to a past event", () => {
    const css = all["../components/EventCard.css"] ?? "";
    const rule = block(css, ".bu-event.is-ended .bu-event__title a,\n.bu-event.is-ended .bu-event__title a:visited");
    expect(rule).toContain("color: var(--color-text-muted)");
    expect(rule).not.toContain("text-decoration");
  });

  it("never hides the underline or the link color of a text link on hover or by a later rule for the same selector", () => {
    for (const [file, selector] of textLinks) {
      const css = all[file] ?? "";
      const rules = css.match(new RegExp(`(^|[},\\s])${escape(selector)}(:hover)?\\s*\\{[^}]*\\}`, "g")) ?? [];
      for (const rule of rules) {
        expect(rule, `${file} ${selector}`).not.toMatch(/text-decoration:\s*none/);
        expect(rule, `${file} ${selector}`).not.toMatch(/(^|[^-])color:\s*(inherit|var\(--color-text(-muted)?\))/);
      }
    }
  });

  it("leaves controls drawn as buttons, tabs, tags, menus, whole-card links and the site logo out of the link colors, since their shape already says they can be pressed", () => {
    for (const [file, selector] of controls) {
      const css = all[file] ?? "";
      expect(css, file).toContain(selector);
      expect(css.match(new RegExp(`${escape(selector)}[^{]*\\{[^}]*--color-link`)), `${file} ${selector}`).toBeNull();
    }
  });
});
