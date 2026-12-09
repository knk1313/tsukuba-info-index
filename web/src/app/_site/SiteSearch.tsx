"use client";

import { useRouter } from "next/navigation";
import { SearchField } from "@/components";

export function SiteSearch({ size = "sm", defaultValue }: { size?: "sm" | "md"; defaultValue?: string }) {
  const router = useRouter();
  return (
    <SearchField
      size={size}
      label="イベントと施設をキーワードで探す"
      placeholder="例：図書館、祭り、公民館"
      defaultValue={defaultValue}
      onSearch={(query) => router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/events")}
    />
  );
}
