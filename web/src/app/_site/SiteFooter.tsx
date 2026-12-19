import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="app__footer">
      <p>
        掲載情報は、自治体のオープンデータと公式サイトをもとにしています。最新の情報は公式サイトで確かめてください。
      </p>
      <p>
        <Link href="/privacy">外部送信について</Link>
      </p>
    </footer>
  );
}
