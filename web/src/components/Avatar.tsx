"use client";

import { useState } from "react";
import { cx } from "./cx";
import "./Avatar.css";

export const AVATAR_SIZES = ["xs", "sm", "md", "lg"] as const;
export type AvatarSize = (typeof AVATAR_SIZES)[number];

export interface AvatarProps {
  name: string;
  src?: string;
  size?: AvatarSize;
  className?: string;
}

export function Avatar({ name, src, size = "md", className }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;
  return (
    <span className={cx("bu-avatar", `bu-avatar--${size}`, className)}>
      {showImage ? (
        <img src={src} alt={name} onError={() => setFailedSrc(src ?? null)} />
      ) : (
        <span role="img" aria-label={name} className="bu-avatar__initial">
          {Array.from(name.trim())[0] ?? "?"}
        </span>
      )}
    </span>
  );
}
