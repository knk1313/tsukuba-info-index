"use client";

import { useState, type ReactNode } from "react";
import type { Author } from "./AuthorByline";
import { Avatar } from "./Avatar";
import { Button } from "./Button";
import { cx } from "./cx";
import "./AuthorProfileCard.css";

export interface ProfileLink {
  label: string;
  href: string;
  icon?: ReactNode;
}

export interface AuthorProfileCardProps {
  author: Author;
  bio?: string;
  followers?: number;
  following?: boolean;
  defaultFollowing?: boolean;
  onFollowingChange?: (following: boolean) => void;
  links?: ProfileLink[];
  className?: string;
}

const formatter = new Intl.NumberFormat("ja-JP");

export function AuthorProfileCard({
  author,
  bio,
  followers,
  following,
  defaultFollowing = false,
  onFollowingChange,
  links,
  className,
}: AuthorProfileCardProps) {
  const [internal, setInternal] = useState(defaultFollowing);
  const isFollowing = following ?? internal;
  return (
    <section className={cx("bu-profile", className)} aria-label={`${author.name}のプロフィール`}>
      <div className="bu-profile__head">
        <Avatar name={author.name} src={author.avatar} size="lg" />
        <div className="bu-profile__who">
          {author.href ? (
            <a className="bu-profile__name" href={author.href}>
              {author.name}
            </a>
          ) : (
            <span className="bu-profile__name">{author.name}</span>
          )}
          {followers !== undefined && (
            <span className="bu-profile__followers">フォロワー {formatter.format(followers)}</span>
          )}
        </div>
        <Button
          size="sm"
          variant={isFollowing ? "secondary" : "primary"}
          aria-pressed={isFollowing}
          className="bu-profile__follow"
          onClick={() => {
            const next = !isFollowing;
            if (following === undefined) setInternal(next);
            onFollowingChange?.(next);
          }}
        >
          {isFollowing ? "フォロー中" : "フォロー"}
        </Button>
      </div>
      {bio && <p className="bu-profile__bio">{bio}</p>}
      {links && links.length > 0 && (
        <ul className="bu-profile__links">
          {links.map((link) => (
            <li key={link.href}>
              <a href={link.href}>
                {link.icon}
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
