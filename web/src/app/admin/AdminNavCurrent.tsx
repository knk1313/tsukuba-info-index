"use client";

import { usePathname } from "next/navigation";
import { AdminNav, type AdminNavItem } from "@/components";
import { ADMIN_BREAKPOINT } from "./breakpoint";

export function AdminNavCurrent({ items }: { items: AdminNavItem[] }) {
  const pathname = usePathname();
  const current = [...items]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => (item.href === "/admin" ? pathname === "/admin" || pathname.startsWith("/admin/review") : pathname.startsWith(item.href)));
  return <AdminNav items={items} current={current?.id} breakpoint={ADMIN_BREAKPOINT} />;
}
