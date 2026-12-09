import type { ReactNode } from "react";
import { Avatar } from "./Avatar";
import { cx } from "./cx";
import { formatDate } from "./format";
import "./AuthorByline.css";

export const BYLINE_SIZES = ["sm", "md"] as const;
export type BylineSize = (typeof BYLINE_SIZES)[number];

export interface Author {
  name: string;
  avatar?: string;
  href?: string;
}

export interface AuthorBylineProps {
  author: Author;
  date?: string;
  size?: BylineSize;
  action?: ReactNode;
  className?: string;
}

export function AuthorByline({ author, date, size = "md", action, className }: AuthorBylineProps) {
  const name = author.href ? (
    <a className="bu-byline__name" href={author.href}>
      {author.name}
    </a>
  ) : (
    <span className="bu-byline__name">{author.name}</span>
  );
  return (
    <div className={cx("bu-byline", `bu-byline--${size}`, className)}>
      <Avatar name={author.name} src={author.avatar} size={size === "sm" ? "xs" : "md"} />
      <div className="bu-byline__text">
        {name}
        {date && (
          <time className="bu-byline__date" dateTime={date}>
            {formatDate(date)}
          </time>
        )}
      </div>
      {action && <div className="bu-byline__action">{action}</div>}
    </div>
  );
}
