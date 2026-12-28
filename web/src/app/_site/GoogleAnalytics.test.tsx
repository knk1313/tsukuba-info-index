import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GoogleAnalytics } from "./GoogleAnalytics";
import { googleTagCode } from "@/lib/analytics";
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
    expect(source).toContain("{googleTagCode(measurementId)}");
    expect(googleTagCode("G-TEST")).toContain("gtag('config', 'G-TEST');");
  });

  const run = (cookie: string) => {
    const listeners: ((e: unknown) => void)[] = [];
    const win: Record<string, unknown> & { dataLayer?: ArrayLike<unknown>[] } = {};
    const doc = { cookie, addEventListener: (_: string, listener: (e: unknown) => void) => listeners.push(listener) };
    new Function("window", "document", `with (window) { ${googleTagCode("G-TEST")} }`)(win, doc);
    return { win, listeners };
  };

  it("sends one event per click on a marked link, so moves to the official site, the application page and the source can be told apart, and sends nothing for unmarked links", () => {
    const { win, listeners } = run("");
    const click = (kind: string | null) =>
      listeners[0]({ target: { closest: () => (kind ? { getAttribute: () => kind, href: "https://example.com/a" } : null) } });
    const before = win.dataLayer?.length ?? 0;
    click(null);
    expect(win.dataLayer).toHaveLength(before);
    click("official");
    expect(Array.from(win.dataLayer?.[before] ?? [])).toEqual(["event", "outbound_official", { link_url: "https://example.com/a" }]);
  });

  it("turns Google's own switch ga-disable on for a browser that asked to be left out, before the first call to gtag as Google requires", () => {
    expect(run("a=1; visit_count=off").win["ga-disable-G-TEST"]).toBe(true);
    const code = googleTagCode("G-TEST");
    expect(code.indexOf("ga-disable-")).toBeLessThan(code.indexOf("gtag("));
  });

  it("does not touch the switch for anyone else, so visitors are measured exactly as before, and does not look for signs of automation, since visits by other people's agents count", () => {
    expect(run("theme=dark").win).not.toHaveProperty("ga-disable-G-TEST");
    expect(googleTagCode("G-TEST")).not.toContain("webdriver");
  });

  it("is placed only in the public site layout, so the admin screens and the canvas are not measured", () => {
    expect(siteLayout).toContain("<GoogleAnalytics measurementId={gaMeasurementId()} />");
    expect(rootLayout).not.toContain("GoogleAnalytics");
  });
});
