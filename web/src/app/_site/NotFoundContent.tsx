import Link from "next/link";
import { ShortcutLinks } from "@/components";
import { WEEKEND_HREF, WEEKEND_KIDS_HREF } from "@/lib/home";

export function NotFoundContent() {
  return (
    <main className="app__main">
      <h1 className="app__page-title">ページが見つかりません</h1>
      <p className="app__empty">
        終了したイベントか、掲載を終えた情報です。URLが間違っていることもあります。<Link href="/">トップ</Link>から探し直せます。
      </p>
      <ShortcutLinks
        label="これからのイベント"
        links={[
          { label: "今週末のイベント", href: WEEKEND_HREF },
          { label: "今週末の子供向けイベント", href: WEEKEND_KIDS_HREF },
        ]}
      />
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
            <Link href="/workspaces">作業場所</Link>
          </li>
          <li>
            <Link href="/areas">地域から探す</Link>
          </li>
        </ul>
      </section>
    </main>
  );
}
