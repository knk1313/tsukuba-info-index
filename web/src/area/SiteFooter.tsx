import type { ReactNode } from "react";
import "./SiteFooter.css";

export function SiteFooter({ children }: { children: ReactNode }) {
  return (
    <footer className="app__footer">
      <p>
        掲載情報は、自治体のオープンデータと公式サイトをもとにしています。最新の情報は公式サイトで確かめてください。
      </p>
      <p>{children}</p>
    </footer>
  );
}
