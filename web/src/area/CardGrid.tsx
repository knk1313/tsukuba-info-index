import type { ReactNode } from "react";

export function CardGrid({ children }: { children: ReactNode }) {
  return <div className="app__event-grid">{children}</div>;
}
