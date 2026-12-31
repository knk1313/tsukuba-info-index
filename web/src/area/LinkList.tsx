import type { ReactNode } from "react";
import { Link } from "../platform/link";

export interface ListedLink {
  href: string;
  label: ReactNode;
  after?: ReactNode;
}

export function LinkList({ links }: { links: readonly ListedLink[] }) {
  return (
    <ul className="app__links">
      {links.map(({ href, label, after }) => (
        <li key={href}>
          <Link href={href}>{label}</Link>
          {after}
        </li>
      ))}
    </ul>
  );
}
