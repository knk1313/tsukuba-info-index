import type { ReactNode } from "react";
import { Link } from "../platform/link";

export interface SectionLink {
  label: ReactNode;
  href: string;
}

function SectionHead({ heading, links }: { heading: ReactNode; links: readonly SectionLink[] }) {
  return (
    <div className="app__section-head">
      <h2>{heading}</h2>
      {links.map((link) => (
        <Link key={link.href} href={link.href}>
          {link.label}
        </Link>
      ))}
    </div>
  );
}

export function PageSection({ heading, links = [], id, children }: { heading: ReactNode; links?: readonly SectionLink[]; id?: string; children: ReactNode }) {
  return (
    <section id={id} className="app__section">
      <SectionHead heading={heading} links={links} />
      {children}
    </section>
  );
}

export function DetailSection({
  heading,
  links,
  mark,
  id,
  children,
}: {
  heading: ReactNode;
  links?: readonly SectionLink[];
  mark?: ReactNode;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="app__detail">
      {links ? (
        <SectionHead heading={heading} links={links} />
      ) : mark !== undefined ? (
        <div className="app__season-head">
          {mark}
          <h2>{heading}</h2>
        </div>
      ) : (
        <h2>{heading}</h2>
      )}
      {children}
    </section>
  );
}
