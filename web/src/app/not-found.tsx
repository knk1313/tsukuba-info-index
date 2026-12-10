import type { Metadata } from "next";
import "./site.css";
import { NotFoundContent } from "./_site/NotFoundContent";
import { SiteFooter } from "./_site/SiteFooter";
import { SiteHeader } from "./_site/SiteHeader";

export const metadata: Metadata = {
  title: "ページが見つかりません | つくばについて",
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
