import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import tokens from "../styles/tokens.css?raw";
import { STATUS_BADGE_TONES, StatusBadge } from ".";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

describe("StatusBadge", () => {
  it("shows the label as text, so the state never depends on color alone", () => {
    expect(html(<StatusBadge label="中止" tone="danger" />)).toMatch(/>中止<\/span>$/);
  });

  it("uses the neutral tone by default", () => {
    expect(html(<StatusBadge label="不明" />)).toContain("bu-status--neutral");
  });

  it("marks only the danger and warning tones as emphasized, so cancellations stand out from the rest", () => {
    const emphasized = STATUS_BADGE_TONES.filter((tone) => html(<StatusBadge label="x" tone={tone} />).includes("is-emphasized"));
    expect(emphasized).toEqual(["warning", "danger"]);
  });

  it("shows only the label, without a dot or any other mark in front of it", () => {
    expect(html(<StatusBadge label="開催中" tone="success" />)).toBe('<span class="bu-status bu-status--success">開催中</span>');
  });

  it("has a light and a dark color token for every tone that brings its own color", () => {
    for (const tone of ["info", "success", "warning", "danger"]) {
      expect(tokens.match(new RegExp(`--color-${tone}:`, "g")), tone).toHaveLength(2);
      expect(tokens.match(new RegExp(`--color-${tone}-soft:`, "g")), `${tone}-soft`).toHaveLength(2);
    }
  });
});
