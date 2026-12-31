import type { ReactNode } from "react";
import { Link } from "../platform/link";
import "./SiteHeader.css";

export interface SiteNavItem {
  label: string;
  href: string;
}

export function currentItem(items: readonly SiteNavItem[], pathname: string): string | undefined {
  return items.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))?.href;
}

export function SiteHeader({ name, children }: { name: string; children: ReactNode }) {
  return (
    <header className="app__header">
      <Link className="app__logo" href="/">
        {name}
      </Link>
      {children}
    </header>
  );
}
