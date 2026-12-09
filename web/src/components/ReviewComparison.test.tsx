import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { REVIEW_FLAGS, ReviewComparison, reviewFlags, type ReviewItem } from ".";
import source from "./ReviewComparison.tsx?raw";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const items = (markup: string) => markup.match(/<article class="bu-review__item[^"]*">.*?<\/article>/g) ?? [];

const base: ReviewItem = {
  key: "title",
  label: "名称",
  current: "冬の星空観察会",
  incoming: "冬の星空観察会",
  source: "opendata",
  evidence: "冬の星空観察会を開催します。",
  evidenceUrl: "https://example.com/events/star",
  evidenceFound: true,
};

describe("reviewFlags", () => {
  it("covers a changed value, evidence missing from the source, and an empty required value", () => {
    expect(REVIEW_FLAGS).toEqual(["changed", "evidenceMissing", "requiredEmpty"]);
  });

  it("flags nothing when the value is the same and the evidence was found", () => {
    expect(reviewFlags(base)).toEqual([]);
  });

  it("flags a change, treating null and an empty string as the same empty value", () => {
    expect(reviewFlags({ ...base, incoming: "冬の星空観察会2026" })).toEqual(["changed"]);
    expect(reviewFlags({ ...base, current: null, incoming: "" })).toEqual([]);
  });

  it("flags evidence missing only when the check ran and failed, not when it never ran", () => {
    expect(reviewFlags({ ...base, evidenceFound: false })).toEqual(["evidenceMissing"]);
    expect(reviewFlags({ ...base, evidenceFound: null })).toEqual([]);
  });

  it("flags a required item whose incoming value is empty or only spaces", () => {
    expect(reviewFlags({ ...base, required: true, current: "", incoming: "  " })).toEqual(["changed", "requiredEmpty"]);
    expect(reviewFlags({ ...base, required: true, current: null, incoming: null })).toEqual(["requiredEmpty"]);
  });
});

describe("ReviewComparison", () => {
  const all: ReviewItem[] = [
    base,
    { ...base, key: "date", label: "開催日", current: "2026/12/12", incoming: "2026/12/13", source: "ai" },
    { ...base, key: "fee", label: "料金", current: "500円", incoming: "無料", source: "ai", evidenceFound: false },
    { ...base, key: "venue", label: "会場", current: null, incoming: null, source: "auto", required: true },
  ];

  it("summarises how many items need attention", () => {
    expect(html(<ReviewComparison items={all} />)).toContain('<p class="bu-review__summary">4項目のうち、変更 2件・要確認 2件</p>');
  });

  it("shows the current and incoming values side by side, and says empty instead of leaving a gap", () => {
    const [, , , venue] = items(html(<ReviewComparison items={all} />));
    expect(venue).toMatch(/<dt>今の値<\/dt><dd class="is-empty">（空）<\/dd><dt>取り込んだ値<\/dt><dd class="is-empty">（空）<\/dd>/);
  });

  it("marks each flagged item with a class and words, so it does not depend on color alone", () => {
    const [same, changed, missing, empty] = items(html(<ReviewComparison items={all} />));
    expect(same).not.toContain("bu-review__flag");
    expect(changed).toMatch(/is-changed.*<span class="bu-review__flag is-changed">変更あり<\/span>/);
    expect(missing).toMatch(/is-evidenceMissing.*<span class="bu-review__flag is-evidenceMissing">根拠が見つからない<\/span>/);
    expect(empty).toMatch(/is-requiredEmpty.*<span class="bu-review__flag is-requiredEmpty">必須が空<\/span>/);
  });

  it("shows where the incoming value came from with the provenance badge", () => {
    const [, changed] = items(html(<ReviewComparison items={all} />));
    expect(changed).toContain('<span class="bu-prov bu-prov--ai"><span class="bu-prov__sr">値の出どころ：</span>AI</span>');
  });

  it("shows short evidence in full and folds long evidence into a details element that opens without JavaScript", () => {
    expect(items(html(<ReviewComparison items={[base]} />))[0]).toContain(
      '<blockquote class="bu-review__quote">冬の星空観察会を開催します。</blockquote>',
    );
    const long = "あ".repeat(120);
    const markup = html(<ReviewComparison items={[{ ...base, evidence: long }]} evidenceCollapseAfter={80} />);
    expect(markup).toMatch(/<details class="bu-review__evidence"><summary>根拠の文（120文字）を読む<\/summary><blockquote class="bu-review__quote">あ{120}<\/blockquote><\/details>/);
  });

  it("says there is no evidence when the item has none", () => {
    expect(html(<ReviewComparison items={[{ ...base, evidence: null }]} />)).toContain('<p class="bu-review__noquote">根拠の文はありません</p>');
  });

  it("links the source page in a new tab with rel=noopener, and only for http URLs", () => {
    expect(html(<ReviewComparison items={[base]} />)).toMatch(
      /<a class="bu-review__source" href="https:\/\/example.com\/events\/star" target="_blank" rel="noopener">元のページ/,
    );
    expect(html(<ReviewComparison items={[{ ...base, evidenceUrl: "javascript:alert(1)" }]} />)).not.toContain("bu-review__source");
  });

  it("renders each item heading at one level below the title", () => {
    const markup = html(<ReviewComparison items={[base]} headingLevel={3} />);
    expect(markup).toContain('<h3 class="bu-review__title">');
    expect(markup).toContain('<h4 class="bu-review__label">名称</h4>');
  });

  it("is a server component, since folding uses the details element", () => {
    expect(source).not.toContain('"use client"');
  });
});
