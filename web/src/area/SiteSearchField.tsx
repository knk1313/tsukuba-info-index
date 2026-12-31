"use client";

import { SearchField } from "../components/SearchField";

export function searchHref(query: string): string {
  return query ? `/search?q=${encodeURIComponent(query)}` : "/events";
}

export function SiteSearchField({ size = "sm", defaultValue, onNavigate }: { size?: "sm" | "md"; defaultValue?: string; onNavigate: (href: string) => void }) {
  return (
    <SearchField
      size={size}
      label="イベントと施設をキーワードで探す"
      placeholder="例：図書館、祭り、公民館"
      defaultValue={defaultValue}
      onSearch={(query) => onNavigate(searchHref(query))}
    />
  );
}
