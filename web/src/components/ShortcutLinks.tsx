import { Fragment, type ReactNode } from "react";
import { cx } from "./cx";
import "./ShortcutLinks.css";

export interface ShortcutLink {
  label: string;
  href: string;
  icon?: ReactNode;
}

export interface ShortcutLinksProps {
  label: string;
  links: readonly ShortcutLink[];
  className?: string;
}

const PHRASE_ENDS = /[の・](?=.)|[^ァ-ヶー](?=[ァ-ヶ])/g;

const fourAcross = (count: number) => count === 4 || (count > 6 && count !== 9);

function PhrasedLabel({ label }: { label: string }) {
  return (
    <span className="bu-shortcuts__label">
      {label.replace(PHRASE_ENDS, "$&\n").split("\n").map((phrase, index) => (
        <Fragment key={index}>
          {index > 0 && <wbr />}
          {phrase}
        </Fragment>
      ))}
    </span>
  );
}

export function ShortcutLinks({ label, links, className }: ShortcutLinksProps) {
  if (links.length === 0) return null;
  const hasIcons = links.some((link) => link.icon);
  return (
    <nav className={cx("bu-shortcuts", className)} aria-label={label}>
      <ul className={cx("bu-shortcuts__list", hasIcons && "has-icons", hasIcons && fourAcross(links.length) && "is-four")}>
        {links.map((link) => (
          <li key={link.href}>
            <a className="bu-shortcuts__link" href={link.href}>
              {link.icon}
              {hasIcons ? <PhrasedLabel label={link.label} /> : link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
