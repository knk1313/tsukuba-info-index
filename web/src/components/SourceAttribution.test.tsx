import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FRESHNESS_STATES, SourceAttribution, getFreshness, type Source } from ".";
import css from "./SourceAttribution.css?raw";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

const NOW = "2026-12-09T12:00:00+09:00";
const sources: Source[] = [
  {
    name: "浜松市オープンデータ",
    url: "https://example.com/opendata/events.csv",
    retrievedAt: "2026-12-01T03:00:00+09:00",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/deed.ja",
  },
  {
    name: "OpenStreetMap",
    url: "https://www.openstreetmap.org/",
    retrievedAt: null,
    license: "© OpenStreetMap contributors",
  },
];

describe("getFreshness", () => {
  it("is fresh up to the threshold and stale after it", () => {
    expect(getFreshness("2026-09-10T12:00:00+09:00", NOW, 90)).toBe("fresh");
    expect(getFreshness("2026-09-10T11:59:00+09:00", NOW, 90)).toBe("stale");
  });

  it("is unknown without a check time or without now, because the component never reads the clock itself", () => {
    expect(getFreshness(null, NOW, 90)).toBe("unknown");
    expect(getFreshness("2026-12-01T00:00:00+09:00", undefined, 90)).toBe("unknown");
    expect(getFreshness("昨日", NOW, 90)).toBe("unknown");
  });

  it("treats a check time in the future as fresh rather than failing", () => {
    expect(getFreshness("2026-12-10T00:00:00+09:00", NOW, 90)).toBe("fresh");
  });

  it("covers exactly three states", () => {
    expect(FRESHNESS_STATES).toEqual(["fresh", "stale", "unknown"]);
  });
});

describe("SourceAttribution full", () => {
  const full = (extra: Partial<React.ComponentProps<typeof SourceAttribution>> = {}) =>
    html(<SourceAttribution sources={sources} checkedAt="2026-12-01T10:00:00+09:00" now={NOW} {...extra} />);

  it("is a section with a heading, h2 by default", () => {
    expect(full()).toMatch(/^<section class="bu-source bu-source--full"><h2 class="bu-source__title">情報の出典<\/h2>/);
    expect(full({ headingLevel: 3 })).toContain('<h3 class="bu-source__title">');
  });

  it("marks the source link for counting clicks but not the licence link, which says nothing about where readers go next", () => {
    expect(full().match(/data-outbound="source"/g)).toHaveLength(2);
    expect(full()).not.toMatch(/data-outbound="source"[^>]*creativecommons|creativecommons[^>]*data-outbound/);
  });

  it("shows the last check time in Japan time inside a time element that keeps the ISO value", () => {
    expect(full()).toContain('最終確認 <time dateTime="2026-12-01T10:00:00+09:00">2026/12/1 10:00</time>');
  });

  it("shows the freshness as a badge, and adds a warning sentence only when stale", () => {
    expect(full()).toMatch(/bu-status--success[^>]*>.*確認済み/);
    expect(full()).not.toContain("bu-source__note");
    const stale = full({ checkedAt: "2026-06-01T10:00:00+09:00" });
    expect(stale).toMatch(/bu-status--warning[^>]*>.*古い可能性あり/);
    expect(stale).toContain('<p class="bu-source__note">');
  });

  it("still shows the badge and the checked time when they are known", () => {
    const markup = full();
    expect(markup).toContain('<div class="bu-source__status">');
    expect(markup).toMatch(/bu-status--success[^>]*>.*確認済み/);
    expect(markup).toContain('最終確認 <time dateTime="2026-12-01T10:00:00+09:00">');
  });

  it("omits only the badge when there is no now to judge freshness, keeping the checked time and never saying 鮮度不明", () => {
    const markup = full({ now: undefined });
    expect(markup).not.toContain("bu-status");
    expect(markup).not.toContain("鮮度不明");
    expect(markup).toContain('最終確認 <time dateTime="2026-12-01T10:00:00+09:00">');
  });

  it("uses the stale threshold given by the caller", () => {
    expect(full({ staleAfterDays: 7 })).toMatch(/bu-status--warning/);
  });

  it("omits the freshness badge and the checked time when nothing has been checked, instead of saying 不明", () => {
    for (const checkedAt of [null, undefined, "not a date"]) {
      const markup = full({ checkedAt });
      expect(markup, String(checkedAt)).not.toContain("bu-source__status");
      expect(markup, String(checkedAt)).not.toContain("最終確認");
      expect(markup, String(checkedAt)).not.toContain("不明");
      expect(markup, String(checkedAt)).toContain("浜松市オープンデータ");
    }
  });

  it("links each source name to its URL in a new tab with rel=noopener", () => {
    expect(full()).toMatch(/<a href="https:\/\/example.com\/opendata\/events.csv" target="_blank" rel="noopener"[^>]*>浜松市オープンデータ/);
  });

  it("shows each retrieval time that is known", () => {
    expect(full()).toContain('取得 <time dateTime="2026-12-01T03:00:00+09:00">2026/12/1 03:00</time>');
  });

  it("omits the retrieved time of a source when it is unknown or unreadable, keeping its name and license", () => {
    const items = (markup: string) => markup.match(/<li class="bu-source__item">.*?<\/li>/g) ?? [];
    const osm = items(full())[1];
    expect(osm).toContain("OpenStreetMap");
    expect(osm).toContain("© OpenStreetMap contributors");
    expect(osm).not.toContain("bu-source__retrieved");
    expect(osm).not.toContain("不明");
    const unreadable = items(html(<SourceAttribution sources={[{ name: "電話での確認", retrievedAt: "not a date" }]} now={NOW} />))[0];
    expect(unreadable).not.toContain("取得");
  });

  it("shows the license, linked only when it has an http URL", () => {
    const markup = full();
    expect(markup).toMatch(/<a href="https:\/\/creativecommons.org[^"]*" target="_blank" rel="noopener">CC BY 4.0/);
    expect(markup).toContain('<span class="bu-source__license">© OpenStreetMap contributors</span>');
  });

  it("shows a source name as plain text when its URL is missing or not http", () => {
    const markup = html(<SourceAttribution sources={[{ name: "電話での確認", url: "tel:0000" }]} now={NOW} />);
    expect(markup).toContain('<span class="bu-source__name">電話での確認</span>');
    expect(markup).not.toContain("tel:");
  });

  it("says there is no record when the list of sources is empty", () => {
    expect(html(<SourceAttribution sources={[]} now={NOW} />)).toContain('<p class="bu-source__empty">出典の記録はありません。</p>');
  });
});

describe("SourceAttribution inline", () => {
  const inline = (extra: Partial<React.ComponentProps<typeof SourceAttribution>> = {}) =>
    html(<SourceAttribution variant="inline" sources={sources} checkedAt="2026-12-01T10:00:00+09:00" now={NOW} {...extra} />);

  it("fits on one paragraph with the freshness, the check date, the first source and the count of the rest", () => {
    const markup = inline();
    expect(markup).toMatch(/^<p class="bu-source bu-source--inline">/);
    expect(markup).toContain('class="bu-source__fresh is-fresh"');
    expect(markup).toContain(">確認済み<");
    expect(markup).toContain('<time dateTime="2026-12-01T10:00:00+09:00">2026/12/1</time>');
    expect(markup).toContain("出典 浜松市オープンデータ ほか1件");
  });

  it("keeps every license visible, since licenses such as ODbL require attribution wherever the data shows", () => {
    expect(inline()).toContain(">CC BY 4.0、© OpenStreetMap contributors<");
  });

  it("does not link anything, so it can sit inside a card without competing with the card's own link", () => {
    expect(inline()).not.toContain("<a ");
  });

  it("styles only the freshness words it can show, fresh and stale, since unknown is never rendered", () => {
    expect(css).toContain(".bu-source__fresh.is-fresh {");
    expect(css).toContain(".bu-source__fresh.is-stale {");
    expect(css).not.toContain("is-unknown");
  });

  it("shows the freshness as words alone, without a dot in front", () => {
    expect(inline()).toContain('<span class="bu-source__fresh is-fresh">確認済み</span>');
  });

  it("marks stale with its own words, not color alone", () => {
    expect(inline({ checkedAt: "2026-01-01T00:00:00+09:00" })).toMatch(/is-stale[^>]*>.*古い可能性あり/);
  });

  it("omits the freshness badge and the checked time when nothing has been checked, keeping the source and the licenses", () => {
    for (const checkedAt of [null, "not a date"]) {
      const markup = inline({ checkedAt });
      expect(markup, String(checkedAt)).not.toContain("bu-source__fresh");
      expect(markup, String(checkedAt)).not.toContain("最終確認");
      expect(markup, String(checkedAt)).not.toContain("不明");
      expect(markup, String(checkedAt)).toContain("出典 浜松市オープンデータ ほか1件");
      expect(markup, String(checkedAt)).toContain(">CC BY 4.0、© OpenStreetMap contributors<");
    }
  });

  it("omits only the freshness word when there is no now, keeping the check date", () => {
    const markup = inline({ now: undefined });
    expect(markup).not.toContain("bu-source__fresh");
    expect(markup).toContain('<time dateTime="2026-12-01T10:00:00+09:00">2026/12/1</time>');
  });

  it("leaves out the source part when there are no sources", () => {
    expect(inline({ sources: [] })).not.toContain("出典");
  });
});

describe("SourceAttribution on narrow screens", () => {
  const rule = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
  };

  it("flows a long link like text, so the external mark follows the last character instead of sitting apart", () => {
    expect(rule(".bu-source a")).toContain("display: inline;");
    expect(rule(".bu-source a svg")).toContain("display: inline");
    expect(rule(".bu-source a svg")).toContain("vertical-align");
  });
});
