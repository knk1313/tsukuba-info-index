import type { Metadata } from "next";
import { Breadcrumb, Prose } from "@/components";
import { BrowserVisitCountState } from "./VisitCountState";

export const metadata: Metadata = {
  title: "アクセスの集計 | つくばについて",
  robots: { index: false, follow: false },
};

export default function VisitCountPage() {
  return (
    <main className="app__main app__article">
      <div>
        <Breadcrumb items={[{ label: "ホーム", href: "/" }, { label: "アクセスの集計" }]} />
        <h1 className="app__page-title">アクセスの集計</h1>
      </div>
      <Prose>
        <BrowserVisitCountState />
        <p>
          設定はブラウザごとに分かれています。スマホとPC、シークレットウィンドウ、アプリの中で開くブラウザは、それぞれ別です。
        </p>
        <p>除く設定は、最後に除いた日から400日で切れます。Cookieを消したときも切れます。</p>
      </Prose>
    </main>
  );
}
