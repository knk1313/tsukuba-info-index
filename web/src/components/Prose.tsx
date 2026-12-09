import type { ReactNode } from "react";
import { cx } from "./cx";
import "./Prose.css";

export const PROSE_SIZES = ["md", "lg"] as const;
export type ProseSize = (typeof PROSE_SIZES)[number];

export interface ProseProps {
  children: ReactNode;
  size?: ProseSize;
  className?: string;
}

export function Prose({ children, size = "md", className }: ProseProps) {
  return <div className={cx("bu-prose", `bu-prose--${size}`, className)}>{children}</div>;
}
