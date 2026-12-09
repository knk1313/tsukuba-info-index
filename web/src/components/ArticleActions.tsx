"use client";

import { useState } from "react";
import { IconButton } from "./Button";
import { cx } from "./cx";
import { BookmarkIcon, ShareIcon } from "./icons";
import { LikeButton } from "./LikeButton";
import { Menu, type MenuItem } from "./Menu";
import "./ArticleActions.css";

export const ARTICLE_ACTIONS_VARIANTS = ["plain", "floating"] as const;
export type ArticleActionsVariant = (typeof ARTICLE_ACTIONS_VARIANTS)[number];

export interface ArticleActionsProps {
  likes: number;
  liked?: boolean;
  defaultLiked?: boolean;
  onLikedChange?: (liked: boolean) => void;
  bookmarked?: boolean;
  defaultBookmarked?: boolean;
  onBookmarkedChange?: (bookmarked: boolean) => void;
  onShare?: () => void;
  menuItems?: MenuItem[];
  menuLabel?: string;
  variant?: ArticleActionsVariant;
  className?: string;
}

export function ArticleActions({
  likes,
  liked,
  defaultLiked,
  onLikedChange,
  bookmarked,
  defaultBookmarked = false,
  onBookmarkedChange,
  onShare,
  menuItems,
  menuLabel = "記事のメニュー",
  variant = "plain",
  className,
}: ArticleActionsProps) {
  const [internalBookmarked, setInternalBookmarked] = useState(defaultBookmarked);
  const isBookmarked = bookmarked ?? internalBookmarked;
  return (
    <div className={cx("bu-actions", `bu-actions--${variant}`, className)} role="group" aria-label="記事の操作">
      <LikeButton count={likes} liked={liked} defaultLiked={defaultLiked} onLikedChange={onLikedChange} />
      <div className="bu-actions__end">
        <IconButton label="シェア" icon={<ShareIcon size={20} />} onClick={onShare} />
        <IconButton
          label="保存"
          icon={<BookmarkIcon size={20} filled={isBookmarked} />}
          aria-pressed={isBookmarked}
          className={cx(isBookmarked && "is-active")}
          onClick={() => {
            const next = !isBookmarked;
            if (bookmarked === undefined) setInternalBookmarked(next);
            onBookmarkedChange?.(next);
          }}
        />
        {menuItems && menuItems.length > 0 && <Menu label={menuLabel} items={menuItems} triggerSize="md" />}
      </div>
    </div>
  );
}
