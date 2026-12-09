import { cx } from "./cx";
import "./StatusBadge.css";

export const STATUS_BADGE_TONES = ["neutral", "muted", "info", "success", "warning", "danger"] as const;
export type StatusBadgeTone = (typeof STATUS_BADGE_TONES)[number];

export interface StatusBadgeProps {
  label: string;
  tone?: StatusBadgeTone;
  className?: string;
}

const EMPHASIZED: ReadonlySet<StatusBadgeTone> = new Set(["warning", "danger"]);

export function StatusBadge({ label, tone = "neutral", className }: StatusBadgeProps) {
  return (
    <span className={cx("bu-status", `bu-status--${tone}`, EMPHASIZED.has(tone) && "is-emphasized", className)}>
      {label}
    </span>
  );
}
