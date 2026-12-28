const COOKIE = "visit_count";
const MAX_AGE = 400 * 24 * 60 * 60;
const STATE_PAGE = "/count";

export const LEFT_OUT = new RegExp(`(?:^|; )${COOKIE}=off(?:;|$)`);

export function isCounted(cookie: string): boolean {
  return !LEFT_OUT.test(cookie);
}

function pathOnThisSite(to: string | null): string {
  const base = "https://site.invalid";
  if (!to?.startsWith("/") || !URL.canParse(to, base)) return STATE_PAGE;
  const url = new URL(to, base);
  if (url.origin !== base || url.pathname.startsWith("//")) return STATE_PAGE;
  return url.pathname + url.search;
}

export function visitCountResponse(choice: "on" | "off", to: string | null): Response {
  const [value, maxAge] = choice === "off" ? ["off", MAX_AGE] : ["", 0];
  return new Response(null, {
    status: 303,
    headers: {
      Location: pathOnThisSite(to),
      "Set-Cookie": `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
