"use client";

import { useRouter } from "next/navigation";
import { SiteSearchField } from "@/area/SiteSearchField";

export function SiteSearch({ size, defaultValue }: { size?: "sm" | "md"; defaultValue?: string }) {
  const router = useRouter();
  return <SiteSearchField size={size} defaultValue={defaultValue} onNavigate={(href) => router.push(href)} />;
}
