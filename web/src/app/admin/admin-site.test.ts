import { describe, expect, it } from "vitest";
import css from "./admin-site.css?raw";

const narrow = css.slice(css.lastIndexOf("@media (max-width: 640px)"));

describe("admin layout on a narrow screen", () => {
  it("puts the brand on its own line and the site link and logout on the next line, aligned right", () => {
    expect(narrow).toMatch(/\.admin__header \{[^}]*flex-wrap: wrap;/);
    expect(narrow).toMatch(/\.admin__brand \{[^}]*flex-basis: 100%;/);
    expect(narrow).toMatch(/\.admin__header \.admin__site \{[^}]*margin-left: auto;/);
  });

  it("stacks the menu above the page content so the heading and tables get the full width", () => {
    expect(css.indexOf("grid-template-columns: 200px")).toBeLessThan(css.lastIndexOf("@media (max-width: 640px)"));
    expect(narrow).toMatch(/\.admin__body \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
  });
});
