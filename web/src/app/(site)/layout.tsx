import "../site.css";
import { gaMeasurementId } from "@/lib/analytics";
import { GoogleAnalytics } from "../_site/GoogleAnalytics";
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
      <GoogleAnalytics measurementId={gaMeasurementId()} />
    </div>
  );
}
