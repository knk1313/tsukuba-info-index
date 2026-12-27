import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GoogleAnalytics } from "./GoogleAnalytics";
import source from "./GoogleAnalytics.tsx?raw";
import siteLayout from "../(site)/layout.tsx?raw";
import rootLayout from "../layout.tsx?raw";

describe("GoogleAnalytics", () => {
  it("renders nothing when no measurement ID is set", () => {
    expect(renderToStaticMarkup(<GoogleAnalytics measurementId={undefined} />)).toBe("");
  });

  it("loads gtag.js for the given ID after the page becomes interactive, so it does not delay the first paint", () => {
    expect(source).toContain("https://www.googletagmanager.com/gtag/js?id=${measurementId}");
    expect(source).toMatch(/strategy="afterInteractive"/);
    expect(source).toContain("gtag('config', '${measurementId}')");
  });

  it("sends one event per click on a marked link, so moves to the official site, the application page and the source can be told apart, and sends nothing for unmarked links", () => {
    const code = /<Script id="ga4"[^>]*>\s*\{`([\s\S]*?)`\}/.exec(source)?.[1].replace("${measurementId}", "G-TEST") ?? "";
    const listeners: ((e: unknown) => void)[] = [];
    const win: { dataLayer?: ArrayLike<unknown>[] } = {};
    const doc = { addEventListener: (_: string, listener: (e: unknown) => void) => listeners.push(listener) };
    new Function("window", "document", `with (window) { ${code} }`)(win, doc);
    const click = (kind: string | null) =>
      listeners[0]({ target: { closest: () => (kind ? { getAttribute: () => kind, href: "https://example.com/a" } : null) } });
    const before = win.dataLayer?.length ?? 0;
    click(null);
    expect(win.dataLayer).toHaveLength(before);
    click("official");
    expect(Array.from(win.dataLayer?.[before] ?? [])).toEqual(["event", "outbound_official", { link_url: "https://example.com/a" }]);
  });

  it("is placed only in the public site layout, so the admin screens and the canvas are not measured", () => {
    expect(siteLayout).toContain("<GoogleAnalytics measurementId={gaMeasurementId()} />");
    expect(rootLayout).not.toContain("GoogleAnalytics");
  });
});
