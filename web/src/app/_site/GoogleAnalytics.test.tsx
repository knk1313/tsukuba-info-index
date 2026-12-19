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

  it("is placed only in the public site layout, so the admin screens and the canvas are not measured", () => {
    expect(siteLayout).toContain("<GoogleAnalytics measurementId={gaMeasurementId()} />");
    expect(rootLayout).not.toContain("GoogleAnalytics");
  });
});
