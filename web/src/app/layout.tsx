import type { Metadata } from "next";
import "@/styles/tokens.css";
import { SITE_NAME, siteUrl } from "@/lib/seo/config";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: SITE_NAME,
  description: "つくば周辺のイベント、公共施設、公園、作業場所を、出典と最終確認日時つきで探せるデータベース",
  openGraph: { siteName: SITE_NAME, locale: "ja_JP", type: "website" },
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
