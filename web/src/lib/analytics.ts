import { LEFT_OUT } from "./visit-count";

const GA4_ID = /^G-[A-Z0-9]+$/;

export function gaMeasurementId(env: Record<string, string | undefined> = process.env): string | undefined {
  const value = env.GA_MEASUREMENT_ID?.trim();
  return value && GA4_ID.test(value) ? value : undefined;
}

export function googleTagCode(measurementId: string): string {
  return `if (${LEFT_OUT}.test(document.cookie)) window['ga-disable-${measurementId}'] = true;
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${measurementId}');
document.addEventListener('click', function(event){
  var link = event.target.closest && event.target.closest('a[data-outbound]');
  if (link) gtag('event', 'outbound_' + link.getAttribute('data-outbound'), { link_url: link.href });
});`;
}
