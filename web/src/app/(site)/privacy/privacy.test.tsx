import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ExternalTransmission } from "./ExternalTransmission";
import footer from "../../_site/SiteFooter.tsx?raw";
import page from "./page.tsx?raw";

describe("external transmission notice", () => {
  it("names GA4, what is sent, why, and how to opt out while analytics is on", () => {
    const html = renderToStaticMarkup(<ExternalTransmission analytics />);
    expect(html).toContain("Google アナリティクス 4");
    expect(html).toContain("Google LLC");
    expect(html).toContain("閲覧したページのURL");
    expect(html).toContain("利用状況の分析");
    expect(html).toContain("https://policies.google.com/privacy");
    expect(html).toContain("https://tools.google.com/dlpage/gaoptout");
  });

  it("says nothing is sent to third parties while analytics is off, so the notice never claims what the site does not do", () => {
    const html = renderToStaticMarkup(<ExternalTransmission analytics={false} />);
    expect(html).not.toContain("Google アナリティクス");
    expect(html).toContain("外部に送る情報はありません");
  });

  it("reads the same switch as the tag itself", () => {
    expect(page).toContain("<ExternalTransmission analytics={Boolean(gaMeasurementId())} />");
  });

  it("stays out of search results, since it is a notice and not a page people search for", () => {
    expect(page).toContain("robots: { index: false, follow: true }");
  });

  it("is linked from the footer of every public page", () => {
    expect(footer).toContain('href="/privacy"');
  });
});
