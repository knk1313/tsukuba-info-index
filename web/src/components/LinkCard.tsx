import { cx } from "./cx";
import "./LinkCard.css";

export function linkDomain(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return href;
  }
}

export interface LinkCardProps {
  href: string;
  title: string;
  description?: string;
  thumbnail?: string;
  className?: string;
}

export function LinkCard({ href, title, description, thumbnail, className }: LinkCardProps) {
  return (
    <a className={cx("bu-linkcard", className)} href={href} target="_blank" rel="noopener noreferrer">
      <span className="bu-linkcard__body">
        <span className="bu-linkcard__title">{title}</span>
        {description && <span className="bu-linkcard__description">{description}</span>}
        <span className="bu-linkcard__domain">{linkDomain(href)}</span>
      </span>
      {thumbnail && <img src={thumbnail} alt="" className="bu-linkcard__thumb" />}
    </a>
  );
}
