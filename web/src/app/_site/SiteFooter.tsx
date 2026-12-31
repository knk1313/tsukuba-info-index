import Link from "next/link";
import { SiteFooter as Footer } from "@/area/SiteFooter";

export function SiteFooter() {
  return (
    <Footer>
      <Link href="/privacy">外部送信について</Link>
    </Footer>
  );
}
