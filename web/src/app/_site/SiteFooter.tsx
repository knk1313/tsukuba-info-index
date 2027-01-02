import Link from "next/link";
import { SiteFooter as Footer } from "@/area/SiteFooter";

export function SiteFooter() {
  return (
    <Footer>
      <span className="app__footer-links">
        <Link href="/privacy">外部送信について</Link>
        <a href="https://yokohama-kawasaki-about.com">横浜・川崎について</a>
      </span>
    </Footer>
  );
}
