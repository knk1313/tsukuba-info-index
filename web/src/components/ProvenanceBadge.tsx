import { cx } from "./cx";
import "./ProvenanceBadge.css";

export const PROVENANCES = ["ai", "auto", "opendata", "human", "system"] as const;
export type Provenance = (typeof PROVENANCES)[number];

export const PROVENANCE_LABELS: Record<Provenance, string> = {
  ai: "AI",
  auto: "自動",
  opendata: "オープンデータ",
  human: "人",
  system: "システム",
};

export interface ProvenanceBadgeProps {
  source: Provenance;
  describe?: boolean;
  className?: string;
}

export function ProvenanceBadge({ source, describe = false, className }: ProvenanceBadgeProps) {
  return (
    <span className={cx("bu-prov", `bu-prov--${source}`, className)}>
      {describe && <span className="bu-prov__sr">値の出どころ：</span>}
      {PROVENANCE_LABELS[source]}
    </span>
  );
}
