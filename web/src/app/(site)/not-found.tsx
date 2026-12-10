import type { Metadata } from "next";
import { NotFoundContent } from "../_site/NotFoundContent";

export const metadata: Metadata = {
  title: "ページが見つかりません | つくばについて",
  robots: { index: false, follow: true },
};

export default function SiteNotFound() {
  return <NotFoundContent />;
}
