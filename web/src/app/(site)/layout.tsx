import "../site.css";
import { SiteFooter } from "../_site/SiteFooter";
import { SiteHeader } from "../_site/SiteHeader";
import { SmoothScroll } from "../_site/SmoothScroll";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app">
      <SmoothScroll />
      <SiteHeader />
      {children}
      <SiteFooter />
    </div>
  );
}
