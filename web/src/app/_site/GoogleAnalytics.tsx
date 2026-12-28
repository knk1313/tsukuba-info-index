import Script from "next/script";
import { googleTagCode } from "@/lib/analytics";

export function GoogleAnalytics({ measurementId }: { measurementId: string | undefined }) {
  if (!measurementId) return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`} strategy="afterInteractive" />
      <Script id="ga4" strategy="afterInteractive">
        {googleTagCode(measurementId)}
      </Script>
    </>
  );
}
