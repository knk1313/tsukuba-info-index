import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MARKED_THEMES, SeasonMark } from "./SeasonMark";

describe("season marks", () => {
  it("is hidden from screen readers, since the heading beside it already says the name", () => {
    for (const slug of MARKED_THEMES) expect(renderToStaticMarkup(<SeasonMark slug={slug} />)).toContain('aria-hidden="true"');
  });

  it("leaves the heading alone for a theme that has no mark yet", () => {
    expect(renderToStaticMarkup(<SeasonMark slug="unknown" />)).toBe("");
  });
});
