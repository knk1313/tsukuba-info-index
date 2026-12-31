import type { ReactNode } from "react";
import { Link } from "../platform/link";

export function PageTitle({ keepWords = false, children }: { keepWords?: boolean; children: ReactNode }) {
  return <h1 className={keepWords ? "app__page-title app__home-title" : "app__page-title"}>{children}</h1>;
}

export function GuideNote({ children }: { children: ReactNode }) {
  return <p className="app__guide-note">{children}</p>;
}

export function GuideLinks({ as: Tag = "div", children }: { as?: "div" | "p"; children: ReactNode }) {
  return <Tag className="app__guide-links">{children}</Tag>;
}

export function JumpLink({ href, children }: { href: string; children: ReactNode }) {
  if (href.startsWith("#")) {
    return (
      <a className="app__guide-jump" href={href}>
        {children}
      </a>
    );
  }
  if (/^https?:/.test(href)) {
    return (
      <a className="app__guide-jump" href={href} target="_blank" rel="noopener">
        {children}
      </a>
    );
  }
  return (
    <Link className="app__guide-jump" href={href}>
      {children}
    </Link>
  );
}
