import { PageTitle } from "@/area/PageText";
import type { Metadata } from "next";
import { Breadcrumb, Prose } from "@/components";
import { BrowserVisitCountState } from "./VisitCountState";
import { SITE } from "@/site";

export const metadata: Metadata = {
  title: `アクセスの集計 | ${SITE.name}`,
  robots: { index: false, follow: false },
};

export default function VisitCountPage() {
  return (
    <main className="app__main app__article">
      <div>
        <Breadcrumb items={[{ label: "ホーム", href: "/" }, { label: "アクセスの集計" }]} />
        <PageTitle>アクセスの集計</PageTitle>
      </div>
      <Prose>
        <BrowserVisitCountState />
        <p>設定はブラウザごとです。シークレットウィンドウと、アプリの中で開くブラウザも別になります。</p>
        <p>最後に除いた日から400日たつか、Cookieを消すと、集計に戻ります。</p>
      </Prose>
    </main>
  );
}
