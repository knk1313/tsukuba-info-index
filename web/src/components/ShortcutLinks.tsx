import { cx } from "./cx";
import "./ShortcutLinks.css";

export interface ShortcutLink {
  label: string;
  href: string;
}

export interface ShortcutLinksProps {
  label: string;
  links: readonly ShortcutLink[];
  className?: string;
}

export function ShortcutLinks({ label, links, className }: ShortcutLinksProps) {
  if (links.length === 0) return null;
  return (
    <nav className={cx("bu-shortcuts", className)} aria-label={label}>
      <ul className="bu-shortcuts__list">
        {links.map((link) => (
          <li key={link.href}>
            <a className="bu-shortcuts__link" href={link.href}>
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
