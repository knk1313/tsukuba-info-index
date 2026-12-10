import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import navCurrent from "./AdminNavCurrent.tsx?raw";
import css from "./admin-site.css?raw";
import { ADMIN_BREAKPOINT } from "./breakpoint";

const ADMIN_NARROW = `@media (max-width: ${ADMIN_BREAKPOINT}px)`;

function block(source: string, header: string): string {
  const start = source.lastIndexOf(header);
  if (start < 0) return "";
  let depth = 0;
  for (let i = source.indexOf("{", start); i < source.length; i++) {
    if (source[i] === "{") depth++;
    if (source[i] === "}" && --depth === 0) return source.slice(source.indexOf("{", start) + 1, i);
  }
  return "";
}

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pages(path);
    return path.endsWith(".tsx") && !path.endsWith(".test.tsx") ? [path] : [];
  });
}

const narrow = block(css, ADMIN_NARROW);

describe("admin layout on a narrow screen", () => {
  it("switches to the narrow layout at 960px, earlier than the public site's 640px, because the admin is mostly wide tables", () => {
    expect(ADMIN_BREAKPOINT).toBe(960);
    expect(narrow).not.toBe("");
    expect(css).not.toContain("@media (max-width: 640px)");
  });

  it("puts the brand on its own line and the site link and logout on the next line, aligned right", () => {
    expect(narrow).toMatch(/\.admin__header \{[^}]*flex-wrap: wrap;/);
    expect(narrow).toMatch(/\.admin__brand \{[^}]*flex-basis: 100%;/);
    expect(narrow).toMatch(/\.admin__header \.admin__site \{[^}]*margin-left: auto;/);
  });

  it("stacks the menu above the page content so the heading and tables get the full width", () => {
    expect(css.indexOf("grid-template-columns: 200px")).toBeLessThan(css.lastIndexOf(ADMIN_NARROW));
    expect(narrow).toMatch(/\.admin__body \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
  });

  it("folds the menu into the menu button at the same width, through the template's breakpoint option", () => {
    expect(navCurrent).toContain("breakpoint={ADMIN_BREAKPOINT}");
  });

  it("turns every admin table into cards at the same width, through the template's breakpoint option, without copying its CSS", () => {
    const tables = pages(join(__dirname, "(panel)"))
      .map((path) => readFileSync(path, "utf8"))
      .flatMap((source) => source.match(/<DataTable\b[\s\S]*?(?:\/>|>)/g) ?? []);
    expect(tables.length).toBeGreaterThan(0);
    for (const table of tables) expect(table).toContain("breakpoint={ADMIN_BREAKPOINT}");
    expect(css).not.toContain(".bu-table--auto");
    expect(css).not.toContain(".bu-adminnav--auto");
  });
});
