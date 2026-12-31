"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { currentItem } from "@/area/SiteHeader";
import { NavMenu } from "@/components";
import { MENU } from "@/site/menu";

function CurrentNav() {
  const pathname = usePathname();
  const current = currentItem(MENU, pathname);
  return <NavMenu label="サイトのメニュー" items={MENU} current={current} />;
}

export function SiteNav() {
  return (
    <Suspense fallback={<NavMenu label="サイトのメニュー" items={MENU} />}>
      <CurrentNav />
    </Suspense>
  );
}
