import type { Metadata } from "next";
import Link from "next/link";
import "./site.css";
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
      <main className="app__main">
        <h1 className="app__page-title">ページが見つかりません</h1>
        <p className="app__empty">
          URLが間違っているか、掲載を終えた情報です。<Link href="/">トップ</Link>から探し直せます。
        </p>
        <section className="app__section">
          <ul className="app__links">
          <li>
            <Link href="/events">イベント</Link>
          </li>
          <li>
            <Link href="/facilities">公共施設</Link>
          </li>
          <li>
            <Link href="/spots">公園・スポット</Link>
          </li>
          <li>
            <Link href="/areas">地域から探す</Link>
          </li>
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
