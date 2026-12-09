"use client";

import { useState } from "react";
import { cx } from "./cx";
import { HeartIcon } from "./icons";
import "./LikeButton.css";

export const LIKE_BUTTON_SIZES = ["sm", "md"] as const;
export type LikeButtonSize = (typeof LIKE_BUTTON_SIZES)[number];

export interface LikeButtonProps {
  count: number;
  liked?: boolean;
  defaultLiked?: boolean;
  onLikedChange?: (liked: boolean) => void;
  size?: LikeButtonSize;
  disabled?: boolean;
  className?: string;
}

const formatter = new Intl.NumberFormat("ja-JP");

export function LikeButton({
  count,
  liked,
  defaultLiked = false,
  onLikedChange,
  size = "md",
  disabled = false,
  className,
}: LikeButtonProps) {
  const [internal, setInternal] = useState(defaultLiked);
  const isLiked = liked ?? internal;
  const total = count + (isLiked ? 1 : 0);
  return (
    <button
      type="button"
      className={cx("bu-like", `bu-like--${size}`, className)}
      aria-pressed={isLiked}
      aria-label={`いいね ${formatter.format(total)}件`}
      disabled={disabled}
      onClick={() => {
        const next = !isLiked;
        if (liked === undefined) setInternal(next);
        onLikedChange?.(next);
      }}
    >
      <HeartIcon filled={isLiked} size={size === "sm" ? 16 : 20} className="bu-like__icon" />
      <span className="bu-like__count" aria-hidden="true">
        {formatter.format(total)}
      </span>
    </button>
  );
}
