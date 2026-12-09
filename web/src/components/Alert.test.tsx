import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ALERT_TONES, Alert } from ".";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

describe("Alert", () => {
  it("offers success, warning, error and info", () => {
    expect(ALERT_TONES).toEqual(["success", "warning", "error", "info"]);
  });

  it("interrupts the screen reader for errors and warnings, and waits politely for success and info", () => {
    const role = (tone: (typeof ALERT_TONES)[number]) => html(<Alert tone={tone} title="t" />).match(/role="(\w+)"/)![1];
    expect(role("error")).toBe("alert");
    expect(role("warning")).toBe("alert");
    expect(role("success")).toBe("status");
    expect(role("info")).toBe("status");
  });

  it("names the kind in words before the title, so it is not told by color or icon alone", () => {
    expect(html(<Alert tone="error" title="保存できませんでした" />)).toContain(
      '<p class="bu-alert__title"><span class="bu-alert__kind">エラー</span>保存できませんでした</p>',
    );
  });

  it("uses the info tone by default", () => {
    expect(html(<Alert title="t" />)).toContain("bu-alert--info");
  });

  it("hides the icon from assistive technology", () => {
    expect(html(<Alert tone="success" title="t" />)).toMatch(/<span class="bu-alert__icon" aria-hidden="true">/);
  });

  it("renders the body only when given", () => {
    expect(html(<Alert title="t" />)).not.toContain("bu-alert__body");
    expect(html(<Alert title="t">12件を公開しました。</Alert>)).toContain('<div class="bu-alert__body">12件を公開しました。</div>');
  });

  it("renders an optional link as a plain anchor", () => {
    expect(html(<Alert title="t" action={{ label: "確認待ちを見る", href: "/admin/review" }} />)).toContain(
      '<a class="bu-alert__action" href="/admin/review">確認待ちを見る</a>',
    );
    expect(html(<Alert title="t" />)).not.toContain("<a ");
  });
});
