"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { NavMenu } from "@/components";

const ITEMS = [
  { label: "イベント", href: "/events" },
  { label: "季節", href: "/seasons" },
  { label: "公共施設", href: "/facilities" },
  { label: "公園・スポット", href: "/spots" },
  { label: "作業場所", href: "/workspaces" },
  { label: "地域", href: "/areas" },
];

function CurrentNav() {
  const pathname = usePathname();
  const current = ITEMS.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))?.href;
  return <NavMenu label="サイトのメニュー" items={ITEMS} current={current} />;
}

export function SiteNav() {
  return (
    <Suspense fallback={<NavMenu label="サイトのメニュー" items={ITEMS} />}>
      <CurrentNav />
    </Suspense>
  );
}
