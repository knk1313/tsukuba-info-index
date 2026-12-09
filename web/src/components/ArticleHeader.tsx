import type { ReactNode } from "react";
import { AuthorByline, type Author } from "./AuthorByline";
import { cx } from "./cx";
import "./ArticleHeader.css";

export interface ArticleHeaderProps {
  title: string;
  author: Author;
  publishedAt?: string;
  cover?: string;
  coverAlt?: string;
  lead?: string;
  action?: ReactNode;
  className?: string;
}

export function ArticleHeader({ title, author, publishedAt, cover, coverAlt, lead, action, className }: ArticleHeaderProps) {
  return (
    <header className={cx("bu-article-header", className)}>
      {cover && (
        <figure className="bu-article-header__cover">
          <img src={cover} alt={coverAlt ?? ""} />
        </figure>
      )}
      <h1 className="bu-article-header__title">{title}</h1>
      <AuthorByline author={author} date={publishedAt} action={action} />
      {lead && <p className="bu-article-header__lead">{lead}</p>}
    </header>
  );
}
