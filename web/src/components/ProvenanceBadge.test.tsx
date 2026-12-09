import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import tokens from "../styles/tokens.css?raw";
import { PROVENANCES, PROVENANCE_LABELS, ProvenanceBadge } from ".";
import css from "./ProvenanceBadge.css?raw";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

describe("ProvenanceBadge", () => {
  it("covers AI, automation, open data, a person and the system", () => {
    expect(PROVENANCES).toEqual(["ai", "auto", "opendata", "human", "system"]);
  });

  it("names every origin in words, and no two alike", () => {
    expect(new Set(PROVENANCES.map((p) => PROVENANCE_LABELS[p])).size).toBe(PROVENANCES.length);
  });

  it("shows the origin as text, so it never depends on color alone", () => {
    expect(html(<ProvenanceBadge source="ai" />)).toBe('<span class="bu-prov bu-prov--ai">AI</span>');
    expect(html(<ProvenanceBadge source="human" />)).toContain(">人<");
  });

  it("tells screen readers what the badge means when asked to", () => {
    expect(html(<ProvenanceBadge source="ai" describe />)).toContain('<span class="bu-prov__sr">値の出どころ：</span>AI');
  });

  it("draws AI with a dashed border and a person with a solid fill, so the two differ in shape too", () => {
    const rule = (selector: string) => css.slice(css.indexOf(`${selector} {`), css.indexOf("}", css.indexOf(`${selector} {`)));
    expect(rule(".bu-prov--ai")).toContain("border-style: dashed");
    expect(rule(".bu-prov--human")).toContain("background: var(--color-text)");
  });

  it("has a light and a dark token for the AI color", () => {
    expect(tokens.match(/--color-ai:/g)).toHaveLength(2);
    expect(tokens.match(/--color-ai-soft:/g)).toHaveLength(2);
  });
});
