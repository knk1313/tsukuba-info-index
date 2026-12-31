import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import entity from "./(panel)/entities/[id]/page.tsx?raw";
import sources from "./(panel)/sources/page.tsx?raw";
import css from "./admin-site.css?raw";
import { AdminExternalLink } from "./AdminExternalLink";

describe("external links in the admin screens", () => {
  it("opens in a new tab and shows the same external icon as the public source links, with a spoken hint", () => {
    const html = renderToStaticMarkup(<AdminExternalLink href="https://example.jp/">川崎市中原区</AdminExternalLink>);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener"');
    expect(html).toContain("<svg");
    expect(html).toContain("（新しいタブで開きます）");
    expect(css).toMatch(/\.admin__sr \{[^}]*clip-path: inset\(50%\);/);
  });

  it("passes a title through so a shortened label still shows the full name on hover", () => {
    const html = renderToStaticMarkup(
      <AdminExternalLink href="https://example.jp/" title="川崎市中原区ホームページ「イベントカレンダー」">
        川崎市中原区ホームページ「…
      </AdminExternalLink>,
    );
    expect(html).toContain('title="川崎市中原区ホームページ「イベントカレンダー」"');
  });

  it("is used for every link that leaves the admin, instead of a bare anchor", () => {
    for (const source of [entity, sources]) {
      expect(source).toContain("<AdminExternalLink");
      expect(source).not.toMatch(/<a href=\{/);
    }
  });

  it("keeps the source table headers short enough to stay on one line", () => {
    expect(entity).toContain('header: "最終取得"');
    expect(entity).toContain('header: "未検出"');
    expect(entity).not.toContain("最後に見た日時");
    expect(entity).not.toContain("見つからない回数");
  });
});
