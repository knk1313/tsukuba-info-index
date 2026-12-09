import type { ReactNode } from "react";
import { cx } from "./cx";
import { CheckCircleIcon, ErrorIcon, InfoIcon, WarningIcon } from "./icons";
import "./Alert.css";

export const ALERT_TONES = ["success", "warning", "error", "info"] as const;
export type AlertTone = (typeof ALERT_TONES)[number];

const KIND: Record<AlertTone, { label: string; role: "alert" | "status"; Icon: typeof InfoIcon }> = {
  success: { label: "完了", role: "status", Icon: CheckCircleIcon },
  warning: { label: "注意", role: "alert", Icon: WarningIcon },
  error: { label: "エラー", role: "alert", Icon: ErrorIcon },
  info: { label: "お知らせ", role: "status", Icon: InfoIcon },
};

export interface AlertProps {
  title: string;
  tone?: AlertTone;
  children?: ReactNode;
  action?: { label: string; href: string };
  className?: string;
}

export function Alert({ title, tone = "info", children, action, className }: AlertProps) {
  const { label, role, Icon } = KIND[tone];
  return (
    <div role={role} className={cx("bu-alert", `bu-alert--${tone}`, className)}>
      <span className="bu-alert__icon" aria-hidden="true">
        <Icon size={20} />
      </span>
      <div className="bu-alert__content">
        <p className="bu-alert__title">
          <span className="bu-alert__kind">{label}</span>
          {title}
        </p>
        {children != null && <div className="bu-alert__body">{children}</div>}
        {action && (
          <a className="bu-alert__action" href={action.href}>
            {action.label}
          </a>
        )}
      </div>
    </div>
  );
}
