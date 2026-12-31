import type { Metadata } from "next";
import "./site.css";
import { NotFoundContent } from "./_site/NotFoundContent";
import { SiteFooter } from "./_site/SiteFooter";
import { SiteHeader } from "./_site/SiteHeader";
import { SITE } from "@/site";

export const metadata: Metadata = {
  title: `ページが見つかりません | ${SITE.name}`,
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="app">
      <SiteHeader />
      <NotFoundContent />
      <SiteFooter />
    </div>
  );
}
