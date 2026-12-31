import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import css from "./NextStep.css?raw";
import { NextStep } from "./NextStep";

describe("the button to the next step", () => {
  it("opens in a new tab, says so to screen readers, and carries how it is counted", () => {
    const markup = renderToStaticMarkup(<NextStep step={{ href: "https://example.jp/a", label: "確認", outbound: "official" }} />);
    expect(markup).toContain('href="https://example.jp/a" target="_blank" rel="noopener" data-outbound="official"');
    expect(markup).toContain("（新しいタブで開きます）");
    expect(renderToStaticMarkup(<NextStep step={null} />)).toBe("");
  });

  it("wraps a long label on a narrow phone instead of running off the screen, whatever order the style sheets load in, and stays tall enough for a thumb", () => {
    const rule = /\.app__detail \.app__next-step \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toContain("white-space: normal");
    expect(rule).toContain("min-height: 48px");
    expect(rule).toContain("height: auto");
  });
});
