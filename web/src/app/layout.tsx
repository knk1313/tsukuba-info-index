import type { Metadata } from "next";
import "@/styles/tokens.css";
import { OG_IMAGE, SITE_NAME, siteUrl } from "@/lib/seo/config";

const DESCRIPTION =
  "つくば市と土浦市、守谷市など周辺の市町村のイベント、図書館や公民館などの公共施設、公園を、出典と最終確認日時つきで探せます。";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { absolute: `${SITE_NAME}｜つくば周辺のイベント・公共施設・公園を探す` },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: { siteName: SITE_NAME, locale: "ja_JP", type: "website", url: "/", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", images: [OG_IMAGE.url] },
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
};

const themeScript = `(() => {
  const root = document.documentElement;
  if (root.dataset.theme) return;
  const dark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "dark" : "light";
})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
