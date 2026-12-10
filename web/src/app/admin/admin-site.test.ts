import { describe, expect, it } from "vitest";
import adminNav from "@/components/AdminNav.css?raw";
import dataTable from "@/components/DataTable.css?raw";
import css from "./admin-site.css?raw";

const ADMIN_NARROW = "@media (max-width: 960px)";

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

const normalize = (text: string) => text.replace(/\s+/g, " ").trim();
const narrow = block(css, ADMIN_NARROW);

describe("admin layout on a narrow screen", () => {
  it("switches to the narrow layout at 960px, earlier than the public site's 640px, because the admin is mostly wide tables", () => {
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

  it("folds the menu into the menu button, as the template's AdminNav does at 640px", () => {
    const template = normalize(block(adminNav, "@media (max-width: 640px)"));
    const scoped = template.replace(/\.bu-adminnav--auto/g, ".admin .bu-adminnav--auto");
    expect(normalize(narrow)).toContain(scoped);
  });

  it("shows tables as cards with the same rules as the template's DataTable at 640px, so a template update shows up here as a failure", () => {
    const template = normalize(block(dataTable, "@media (max-width: 640px)"));
    const scoped = template.replace(/\.bu-table--auto/g, ".admin__main .bu-table--auto");
    expect(normalize(narrow)).toContain(scoped);
  });

  it("does not tint the inside of a card when the row is hovered or tapped, matching the template's cards layout", () => {
    expect(narrow).toMatch(/\.admin__main \.bu-table--auto tbody tr:hover td \{\s*background: transparent;\s*\}/);
  });
});
