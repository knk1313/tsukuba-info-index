import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PROVENANCE_LABELS, RevisionTimeline, sortRevisions, type Revision } from ".";
import css from "./RevisionTimeline.css?raw";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const rule = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
};
const px = (block: string, property: string) => Number(new RegExp(`\\b${property}: (-?\\d+)(px)?;`).exec(block)?.[1]);
const entries = (markup: string) => markup.split('<li class="bu-timeline__item').slice(1).map((part) => `<li class="bu-timeline__item${part}`);

const revisions: Revision[] = [
  {
    id: "r1",
    at: "2026-12-01T09:00:00+09:00",
    actor: "opendata",
    reason: "オープンデータの定期取り込み",
    changes: [{ field: "名称", before: null, after: "冬の星空観察会" }],
  },
  {
    id: "r3",
    at: "2026-12-08T15:30:00+09:00",
    actor: "human",
    actorName: "佐藤",
    reason: "公式サイトで確認して確定",
    changes: [{ field: "料金", before: "無料", after: "有料 ￥500" }],
  },
  {
    id: "r2",
    at: "2026-12-05T03:00:00+09:00",
    actor: "ai",
    reason: "公式サイトの記載から抽出",
    changes: [
      { field: "開催日", before: "2026/12/12", after: "2026/12/13" },
      { field: "料金", before: "有料 ￥500", after: "無料" },
    ],
  },
];

describe("sortRevisions", () => {
  it("puts the newest first", () => {
    expect(sortRevisions(revisions).map((r) => r.id)).toEqual(["r3", "r2", "r1"]);
  });

  it("puts revisions with an unreadable time last instead of guessing where they belong", () => {
    expect(sortRevisions([{ ...revisions[0], id: "x", at: "不明" }, ...revisions]).map((r) => r.id)).toEqual(["r3", "r2", "r1", "x"]);
  });

  it("does not change the array it was given", () => {
    const copy = [...revisions];
    sortRevisions(revisions);
    expect(revisions).toEqual(copy);
  });
});

describe("RevisionTimeline", () => {
  const markup = html(<RevisionTimeline revisions={revisions} />);

  it("is an ordered list under a heading, newest first", () => {
    expect(markup).toMatch(/^<section class="bu-timeline"><h2 class="bu-timeline__title">変更の履歴<\/h2><ol class="bu-timeline__list">/);
    expect([...markup.matchAll(/dateTime="([^"]+)"/g)].map((m) => m[1])).toEqual([
      "2026-12-08T15:30:00+09:00",
      "2026-12-05T03:00:00+09:00",
      "2026-12-01T09:00:00+09:00",
    ]);
  });

  it("shows the time in Japan time inside a time element", () => {
    expect(markup).toContain('<time dateTime="2026-12-08T15:30:00+09:00">2026/12/8 15:30</time>');
  });

  it("names who made each change with the provenance badge, and the person's name when given", () => {
    const [human, ai] = entries(markup);
    expect(human).toMatch(/^<li class="bu-timeline__item is-human">/);
    expect(human).toContain("bu-prov--human");
    expect(human).toContain('<span class="bu-timeline__actor">佐藤</span>');
    expect(ai).toMatch(/^<li class="bu-timeline__item is-ai">/);
  });

  it("gives every actor its own marker color", () => {
    for (const actor of ["ai", "auto", "opendata", "human", "system"]) {
      expect(css, actor).toMatch(new RegExp(`\\.bu-timeline__item\\.is-${actor} \\.bu-timeline__marker \\{`));
    }
  });

  it("never fills a marker with a surface color, so every marker stands out from the white ring around it on a white page", () => {
    for (const actor of ["ai", "auto", "opendata", "human", "system"]) {
      const marker = rule(`.bu-timeline__item.is-${actor} .bu-timeline__marker`);
      expect(marker, actor).toMatch(/background: var\(--color-[\w-]+\)/);
      expect(marker, actor).not.toMatch(/--color-(surface|bg)/);
    }
  });

  it("runs the line from the center of one marker to the center of the next, so no gap opens above the following marker", () => {
    const marker = rule(".bu-timeline__marker");
    const line = rule(".bu-timeline__item::before");
    const center = px(marker, "top") + px(marker, "height") / 2;
    expect(px(line, "top")).toBe(center);
    expect(px(line, "bottom")).toBe(-center);
  });

  it("centers the line on the markers horizontally", () => {
    const marker = rule(".bu-timeline__marker");
    const line = rule(".bu-timeline__item::before");
    expect(px(line, "left") + px(line, "width") / 2).toBe(px(marker, "left") + px(marker, "width") / 2);
  });

  it("starts every revision closed in a details element, so a long history stays short until a row is opened", () => {
    for (const entry of entries(markup)) {
      expect(entry).toContain('<details class="bu-timeline__details"><summary class="bu-timeline__summary">');
      expect(entry).not.toMatch(/<details[^>]* open/);
    }
  });

  it("keeps the badge, time, person and reason in the summary so a closed row still says what happened, and puts the changed fields inside", () => {
    const [human] = entries(markup);
    const summary = human.slice(human.indexOf("<summary"), human.indexOf("</summary>"));
    const body = human.slice(human.indexOf("</summary>"));
    expect(summary).toContain("bu-prov--human");
    expect(summary).toContain('<time dateTime="2026-12-08T15:30:00+09:00">');
    expect(summary).toContain('<span class="bu-timeline__actor">佐藤</span>');
    expect(summary).toContain('<span class="bu-timeline__reason">公式サイトで確認して確定</span>');
    expect(body).toContain('<ul class="bu-timeline__changes">');
    const none = html(<RevisionTimeline revisions={[{ id: "x", at: "2026-12-01T09:00:00+09:00", actor: "system", changes: [] }]} />);
    expect(none.slice(none.indexOf("</summary>"))).toContain('<p class="bu-timeline__nochange">');
  });

  it("puts the provenance badge first in the summary, before the time and the person", () => {
    for (const entry of entries(markup)) {
      const summary = entry.slice(entry.indexOf("<summary"), entry.indexOf("</summary>"));
      expect(summary.indexOf('class="bu-prov ')).toBeGreaterThan(-1);
      expect(summary.indexOf('class="bu-prov ')).toBeLessThan(summary.indexOf("<time"));
    }
  });

  it("gives the badge in the timeline one width that fits the longest provenance label, centered, so the time starts at the same place on every row", () => {
    const longest = Math.max(...Object.values(PROVENANCE_LABELS).map((label) => label.length));
    const badge = rule(".bu-timeline__head .bu-prov");
    expect(badge).toContain(`width: calc(${longest}em + 16px)`);
    expect(badge).toContain("justify-content: center");
  });

  it("replaces the browser's triangle with a chevron that turns when the row is open, and gives the summary a visible focus ring", () => {
    expect(markup).toContain("bu-timeline__chevron");
    expect(rule(".bu-timeline__summary")).toContain("list-style: none");
    expect(rule(".bu-timeline__summary::-webkit-details-marker")).toContain("display: none");
    expect(rule(".bu-timeline__details[open] .bu-timeline__chevron")).toContain("transform: rotate(180deg)");
    expect(rule(".bu-timeline__summary:focus-visible")).toContain("outline: 2px solid var(--color-focus)");
  });

  it("shows the reason, and each field with its value before and after", () => {
    expect(markup).toContain('<span class="bu-timeline__reason">公式サイトの記載から抽出</span>');
    expect(markup).toContain(
      '<li><span class="bu-timeline__field">開催日</span><del><span class="bu-timeline__sr">変更前：</span>2026/12/12</del><span aria-hidden="true">→</span><ins><span class="bu-timeline__sr">変更後：</span>2026/12/13</ins></li>',
    );
  });

  it("says empty for a missing value instead of leaving a gap", () => {
    expect(markup).toContain('<del class="is-empty"><span class="bu-timeline__sr">変更前：</span>（空）</del>');
  });

  it("says when the time is unknown or no field changed, and leaves out a missing reason", () => {
    const odd = html(<RevisionTimeline revisions={[{ id: "x", at: "不明", actor: "system", changes: [] }]} />);
    expect(odd).toContain('<span class="bu-timeline__time">日時不明</span>');
    expect(odd).not.toContain("bu-timeline__reason");
    expect(odd).toContain('<p class="bu-timeline__nochange">項目の変更はありません</p>');
  });

  it("says there is no history when the list is empty", () => {
    expect(html(<RevisionTimeline revisions={[]} />)).toContain('<p class="bu-timeline__empty">変更の履歴はありません。</p>');
  });
});
