import { cx } from "../components/cx";
import { ExternalIcon } from "../components/icons";
import "./NextStep.css";

export interface Step {
  href: string;
  label: string;
  outbound: "official" | "reserve";
}

export function NextStep({ step }: { step: Step | null }) {
  if (!step) return null;
  return (
    <a className={cx("bu-btn", "bu-btn--primary", "bu-btn--lg", "app__next-step")} href={step.href} target="_blank" rel="noopener" data-outbound={step.outbound}>
      <span className="bu-btn__label">{step.label}</span>
      <ExternalIcon size={16} />
      <span className="bu-entity__sr">（新しいタブで開きます）</span>
    </a>
  );
}
