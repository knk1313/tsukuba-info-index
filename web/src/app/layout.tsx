import type { Metadata } from "next";
import "@/styles/noto-sans-jp.css";
import "@/styles/tokens.css";
import { OG_IMAGE, SITE_NAME, siteUrl } from "@/lib/seo/config";
import { SITE } from "@/site";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { absolute: `${SITE_NAME}｜${SITE.homeHeading.join("")}` },
  description: SITE.description,
  applicationName: SITE_NAME,
  openGraph: { siteName: SITE_NAME, locale: "ja_JP", type: "website", url: "/", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", images: [OG_IMAGE.url] },
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" data-theme="light" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
