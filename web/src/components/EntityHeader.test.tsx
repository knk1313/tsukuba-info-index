import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EntityHeader, isHttpUrl, type EntityHeaderProps } from ".";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

const props: EntityHeaderProps = {
  breadcrumbs: [
    { label: "ホーム", href: "/" },
    { label: "イベント", href: "/events" },
    { label: "冬の星空観察会" },
  ],
  category: "自然・科学",
  title: "冬の星空観察会",
  municipality: "浜松市",
  status: { label: "開催前", tone: "info" },
  summary: "ふたご座流星群を望遠鏡で観察します。",
  officialUrl: "https://example.com/star",
  reservationUrl: "https://example.com/star/apply",
};

const anchors = (markup: string) => markup.match(/<a class="bu-btn[^>]*>.*?<\/a>/g) ?? [];

describe("EntityHeader", () => {
  it("renders the name as the page's only h1", () => {
    const markup = html(<EntityHeader {...props} />);
    expect(markup.match(/<h1/g)).toHaveLength(1);
    expect(markup).toContain('<h1 class="bu-entity__title">冬の星空観察会</h1>');
  });

  it("renders the breadcrumb with the existing Breadcrumb component, marking the last item as the current page", () => {
    const markup = html(<EntityHeader {...props} />);
    expect(markup).toContain('<nav aria-label="パンくずリスト" class="bu-breadcrumb">');
    expect(markup).toContain('<span aria-current="page">冬の星空観察会</span>');
  });

  it("shows the category, the municipality, the status badge and the summary", () => {
    const markup = html(<EntityHeader {...props} />);
    expect(markup).toContain('class="bu-entity__category">自然・科学<');
    expect(markup).toMatch(/class="bu-entity__place">.*浜松市<\/p>/);
    expect(markup).toMatch(/bu-status--info[^>]*>.*開催前/);
    expect(markup).toContain('<p class="bu-entity__summary">ふたご座流星群を望遠鏡で観察します。</p>');
  });

  it("opens both buttons in a new tab with rel=noopener and says so to screen readers", () => {
    const links = anchors(html(<EntityHeader {...props} />));
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link).toContain('target="_blank"');
      expect(link).toContain('rel="noopener"');
      expect(link).toContain('<span class="bu-entity__sr">（新しいタブで開きます）</span>');
    }
  });

  it("puts the reservation first as the primary button and the official site second", () => {
    const [first, second] = anchors(html(<EntityHeader {...props} />));
    expect(first).toMatch(/bu-btn--primary[^>]*href="https:\/\/example.com\/star\/apply".*申込・予約/);
    expect(second).toMatch(/bu-btn--secondary[^>]*href="https:\/\/example.com\/star".*公式サイト/);
  });

  it("marks each button with where it leads, so clicks can be counted separately", () => {
    const [first, second] = anchors(html(<EntityHeader {...props} />));
    expect(first).toContain('data-outbound="reserve"');
    expect(second).toContain('data-outbound="official"');
  });

  it("lets the caller rename the reservation button", () => {
    expect(html(<EntityHeader {...props} reservationLabel="予約する" />)).toContain(">予約する<");
  });

  it("leaves out a button whose URL is missing, and the button row when both are", () => {
    expect(anchors(html(<EntityHeader {...props} reservationUrl={null} />))).toHaveLength(1);
    const markup = html(<EntityHeader {...props} reservationUrl={null} officialUrl={undefined} />);
    expect(markup).not.toContain("bu-entity__actions");
  });

  it("refuses URLs that are not http or https, so data cannot inject a javascript: link", () => {
    expect(anchors(html(<EntityHeader {...props} officialUrl="javascript:alert(1)" reservationUrl="/apply" />))).toHaveLength(0);
    expect(isHttpUrl("https://example.com")).toBe(true);
    expect(isHttpUrl("http://example.com")).toBe(true);
    expect(isHttpUrl("mailto:a@example.com")).toBe(false);
    expect(isHttpUrl("")).toBe(false);
    expect(isHttpUrl(null)).toBe(false);
  });

  it("leaves out the category, the municipality, the status, the summary and an empty breadcrumb when the data has none", () => {
    const markup = html(
      <EntityHeader title="名称" breadcrumbs={[]} category={null} municipality={null} status={null} summary={null} />,
    );
    for (const part of ["bu-breadcrumb", "bu-entity__category", "bu-entity__place", "bu-status", "bu-entity__summary"]) {
      expect(markup, part).not.toContain(part);
    }
  });
});
