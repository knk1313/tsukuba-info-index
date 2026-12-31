import type { Metadata } from "next";
import { NotFoundContent } from "../_site/NotFoundContent";
import { SITE } from "@/site";

export const metadata: Metadata = {
  title: `ページが見つかりません | ${SITE.name}`,
  robots: { index: false, follow: true },
};

export default function SiteNotFound() {
  return <NotFoundContent />;
}
