import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ExternalTransmission } from "./ExternalTransmission";
import footer from "../../_site/SiteFooter.tsx?raw";
import page from "./page.tsx?raw";
import css from "@/area/page.css?raw";
import { SITE } from "@/site";

describe("external transmission notice", () => {
  it("names GA4, what is sent, why, and how to opt out while analytics is on", () => {
    const html = renderToStaticMarkup(<ExternalTransmission analytics />);
    expect(html).toContain("Google アナリティクス 4");
    expect(html).toContain("Google LLC");
    expect(html).toContain("閲覧したページのURL");
    expect(html).toContain("ページ内で押した外部リンクのURL");
    expect(html).toContain("利用状況の分析");
    expect(html).toContain("https://policies.google.com/privacy");
    expect(html).toContain("https://tools.google.com/dlpage/gaoptout");
  });

  it("names only the map while analytics is off, so the notice never claims what the site does not do", () => {
    const html = renderToStaticMarkup(<ExternalTransmission analytics={false} />);
    expect(html).not.toContain("Google アナリティクス");
    expect(html).toContain("地理院タイル");
  });

  it("says that the pages with a map, which each site names, load map images from the Geospatial Information Authority, with or without analytics, and that other pages do not", () => {
    for (const analytics of [true, false]) {
      const html = renderToStaticMarkup(<ExternalTransmission analytics={analytics} />);
      expect(html).toContain("国土地理院");
      expect(html).toContain(`<p>${SITE.mapPages}のページで地図を表示するときに、`);
      expect(html).toContain(`<td>${SITE.mapThings}などの地図の表示</td>`);
      expect(html).toContain("IPアドレス");
      expect(html).toContain("ほかのページでは送りません");
    }
  });

  it("draws the notice with the prose component, as a table whose row headings name each item, so the page needs no component of its own", () => {
    const html = renderToStaticMarkup(<ExternalTransmission analytics />);
    expect(html).toContain('class="bu-prose bu-prose--md"');
    expect(html).toContain("<table>");
    for (const item of ["送り先", "送る情報", "目的", "送り先での扱い", "止める方法"]) {
      expect(html, item).toContain(`<th scope="row">${item}</th>`);
    }
    expect(html).not.toContain("<dl>");
    expect(renderToStaticMarkup(<ExternalTransmission analytics={false} />)).toContain('class="bu-prose bu-prose--md"');
  });

  it("says that information leaves this site before naming where it goes, with or without analytics, since the map sends it either way", () => {
    for (const analytics of [true, false]) {
      expect(renderToStaticMarkup(<ExternalTransmission analytics={analytics} />)).toContain(
        "このサイトでは、利用者の情報を次の外部サービスに送っています。",
      );
    }
  });

  it("keeps each row heading on one line, since the longest one would otherwise break after six characters", () => {
    expect(css).toContain('.app__article .bu-prose th[scope="row"] {\n  white-space: nowrap;\n}');
  });

  it("is laid out like the other reading pages, with the breadcrumb back to the top and the article width", () => {
    expect(page).toContain('<main className="app__main app__article">');
    expect(page).toContain('<Breadcrumb items={[{ label: "ホーム", href: "/" }, { label: "外部送信について" }]} />');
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
