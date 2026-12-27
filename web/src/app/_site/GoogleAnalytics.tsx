import Script from "next/script";

export function GoogleAnalytics({ measurementId }: { measurementId: string | undefined }) {
  if (!measurementId) return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`} strategy="afterInteractive" />
      <Script id="ga4" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${measurementId}');
document.addEventListener('click', function(event){
  var link = event.target.closest && event.target.closest('a[data-outbound]');
  if (link) gtag('event', 'outbound_' + link.getAttribute('data-outbound'), { link_url: link.href });
});`}
      </Script>
    </>
  );
}
