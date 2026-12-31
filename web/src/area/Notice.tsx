import type { ReactNode } from "react";

export function Notice({ children }: { children: ReactNode }) {
  return <p className="app__notice">{children}</p>;
}
