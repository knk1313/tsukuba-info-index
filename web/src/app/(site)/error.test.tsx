import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Button } from "@/components";
import SiteError from "./error";
import source from "./error.tsx?raw";

function buttonsIn(node: ReactNode): ReactElement<{ onClick: () => void }>[] {
  if (Array.isArray(node)) return node.flatMap(buttonsIn);
  if (typeof node !== "object" || node === null || !("props" in node)) return [];
  if (node.type === Button) return [node as ReactElement<{ onClick: () => void }>];
  return buttonsIn((node.props as { children?: ReactNode }).children);
}

describe("a public page whose data could not be read, even after the second try of retryingFetch", () => {
  it("says so in Japanese and offers to load it again or to go to the top page, where Next.js would show an English page without the menu of the site", () => {
    const markup = renderToStaticMarkup(<SiteError retry={() => undefined} />);
    expect(markup).toContain("<h1");
    expect(markup).toContain("ページを読み込めませんでした");
    expect(markup).toContain("もう一度読み込む");
    expect(markup).toContain('href="/"');
  });

  it("reads the data again when the button is pressed, and not before, so that a database in trouble is not asked over and over", () => {
    const retry = vi.fn();
    const buttons = buttonsIn(SiteError({ retry }));
    expect(buttons).toHaveLength(1);
    expect(retry).not.toHaveBeenCalled();
    buttons[0].props.onClick();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("runs in the browser, as Next.js asks of an error page, and leaves the header and footer to the site layout around it", () => {
    expect(source).toMatch(/^"use client";/);
    expect(source).not.toMatch(/SiteHeader|SiteFooter/);
  });
});
