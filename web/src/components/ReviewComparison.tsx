import { cx } from "./cx";
import { ExternalIcon } from "./icons";
import { ProvenanceBadge, type Provenance } from "./ProvenanceBadge";
import { isHttpUrl } from "./url";
import "./ReviewComparison.css";

export const REVIEW_FLAGS = ["changed", "evidenceMissing", "requiredEmpty"] as const;
export type ReviewFlag = (typeof REVIEW_FLAGS)[number];

const FLAG_LABELS: Record<ReviewFlag, string> = {
  changed: "変更あり",
  evidenceMissing: "根拠が見つからない",
  requiredEmpty: "必須が空",
};

export interface ReviewItem {
  key: string;
  label: string;
  current: string | null;
  incoming: string | null;
  source: Provenance;
  evidence?: string | null;
  evidenceUrl?: string | null;
  evidenceFound?: boolean | null;
  required?: boolean;
}

export interface ReviewComparisonProps {
  items: readonly ReviewItem[];
  title?: string;
  headingLevel?: 2 | 3 | 4;
  evidenceCollapseAfter?: number;
  className?: string;
}

export function reviewFlags(item: ReviewItem): ReviewFlag[] {
  const flags: ReviewFlag[] = [];
  if ((item.current ?? "") !== (item.incoming ?? "")) flags.push("changed");
  if (item.evidenceFound === false) flags.push("evidenceMissing");
  if (item.required && !(item.incoming ?? "").trim()) flags.push("requiredEmpty");
  return flags;
}

function Value({ value }: { value: string | null }) {
  return value && value.trim() ? <dd>{value}</dd> : <dd className="is-empty">（空）</dd>;
}

function Evidence({ text, collapseAfter }: { text: string | null | undefined; collapseAfter: number }) {
  if (!text) return <p className="bu-review__noquote">根拠の文はありません</p>;
  const quote = <blockquote className="bu-review__quote">{text}</blockquote>;
  if (text.length <= collapseAfter) return quote;
  return (
    <details className="bu-review__evidence">
      <summary>根拠の文（{text.length}文字）を読む</summary>
      {quote}
    </details>
  );
}

export function ReviewComparison({
  items,
  title = "取り込んだ値の確認",
  headingLevel = 2,
  evidenceCollapseAfter = 80,
  className,
}: ReviewComparisonProps) {
  const Title = `h${headingLevel}` as const;
  const Label = `h${Math.min(headingLevel + 1, 6)}` as "h3" | "h4" | "h5";
  const flagged = items.map((item) => ({ item, flags: reviewFlags(item) }));
  const changed = flagged.filter((f) => f.flags.includes("changed")).length;
  const attention = flagged.filter((f) => f.flags.some((flag) => flag !== "changed")).length;

  return (
    <section className={cx("bu-review", className)}>
      <Title className="bu-review__title">{title}</Title>
      <p className="bu-review__summary">
        {items.length}項目のうち、変更 {changed}件・要確認 {attention}件
      </p>
      <div className="bu-review__list">
        {flagged.map(({ item, flags }) => (
          <article key={item.key} className={cx("bu-review__item", ...flags.map((f) => `is-${f}`))}>
            <div className="bu-review__head">
              <Label className="bu-review__label">{item.label}</Label>
              {flags.map((flag) => (
                <span key={flag} className={cx("bu-review__flag", `is-${flag}`)}>
                  {FLAG_LABELS[flag]}
                </span>
              ))}
              <ProvenanceBadge source={item.source} describe />
            </div>
            <dl className="bu-review__values">
              <dt>今の値</dt>
              <Value value={item.current} />
              <dt>取り込んだ値</dt>
              <Value value={item.incoming} />
            </dl>
            <div className="bu-review__basis">
              <Evidence text={item.evidence} collapseAfter={evidenceCollapseAfter} />
              {isHttpUrl(item.evidenceUrl) && (
                <a className="bu-review__source" href={item.evidenceUrl} target="_blank" rel="noopener">
                  元のページ
                  <ExternalIcon size={13} />
                  <span className="bu-review__sr">（新しいタブで開きます）</span>
                </a>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
